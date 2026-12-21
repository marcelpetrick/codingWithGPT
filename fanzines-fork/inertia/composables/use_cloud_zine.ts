import { computed, ref } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { client } from '~/client'
import { ZineDocumentParser } from '../../shared/fanzine/document.js'
import { useRouter } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { useZineAnalytics } from '~/composables/use_zine_analytics'
import { useI18n } from '~/composables/use_i18n'
import {
  beforeTextFit,
  registerZineSessionReset,
  retainExportAssets,
  retainSnapshotObjectUrls,
  useZineStore,
} from '~/composables/use_zine_store'
import { useZineToast } from '~/composables/use_zine_toast'
import { useZineEditorView } from '~/composables/use_zine_editor_view'
import type { PreparedFanzineFile } from '~/composables/use_fanzine_file'
import type { HydratedZineDocument, ZineAssetRecord, PortableDocument } from '~/types/fanzine_file'
import { PAGE_IDS, getElementImageSrc, type ZineState } from '~/types/zine'
import {
  hydrateCloudDocument,
  rewriteCloudAssetUrl,
  rewriteElementsImageSrcs,
  rewriteSyncedAssetUrls,
} from '~/utils/cloud_asset_urls'
import { privateTabLocked, verifyPrivateTab } from '~/utils/draft_session'
import { buildJsonHeaders } from '~/utils/http'
import {
  clearPendingCloudDraft,
  loadHandoffAndClaimRemix,
  savePendingCloudDraft,
  updatePendingCloudDraft,
  type EditorIntent,
  type PendingCloudDraftFailure,
} from '~/utils/cloud_handoff_idb'
import {
  exportErrorKey,
  hydrateUnpackedFanzineInBrowser,
  validateEditableArchive,
  packZineStateToBytes,
  renderCoverPreview,
  resolveBrowserAssetBytes,
} from '~/utils/fanzine_browser'
import {
  FanzineFileError,
  buildZineDocumentFromState,
  getCanonicalAssetExtension,
  sanitizeBasename,
  unpackFanzineArchive,
} from '~/utils/fanzine_format'
import { takeRemix, type Remix } from '~/utils/remix'
import { triggerBlobDownload } from '~/utils/download'
import { sha256Hex } from '~/utils/sha256'
import { setSignedImageUrls } from '~/utils/zine_image_cache'
import { loadDraftFonts } from '~/utils/bundled_fonts'
import { withDeadline } from '~/utils/with_deadline'
import { ensureZineFontsLoaded } from '~/utils/zine_fonts'
import { getPageElements } from '~/utils/zine_layout'

export type CloudSaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error' | 'conflict'
export type CloudSaveMode = 'auto' | 'manual' | 'copy' | 'share' | 'publish'
export type CloudConflictInfo = { currentVersion: number; updatedAt: string }
export type ConsumedHandoff =
  | { kind: 'cancelled' }
  | { kind: 'remixFailed' }
  | { kind: 'remix'; intent: Remix['intent'] }
  | { kind: 'cloud'; intent: EditorIntent }

export type ReplacementError = 'conflict' | 'quota' | 'image' | 'failed' | 'unknown'

export type CloudReplacement = {
  filename: string
  file: PreparedFanzineFile
  uploadSession?: string
  submitted?: { document: PortableDocument; assets: UploadTarget['assets'] }
}

type ActiveHandoff = {
  original: string
  key: string
  userId: number
}

type SaveResult = Data.Zine.Variants['forSaveResult']
type Creation = {
  source?: { id: number; editor: string }
  key: string
  userId: number
  submitted?: string
  attached: boolean
}

type UploadedAssetInfo = {
  sha256: string
  mimeType: ZineAssetRecord['mimeType']
  bytes: number
  naturalWidth?: number
  naturalHeight?: number
}

type UploadTarget = {
  userId: number
  key: string
  zineId: number | null
  replay?: boolean
  replacementVersion?: number
  source?: Creation['source']
  assets: Map<string, UploadedAssetInfo>
  signal?: AbortSignal
}

const AUTOSAVE_DELAY_MS = 2500
const MAX_CONCURRENT_UPLOADS = 4

const cloudZineId = ref<number | null>(null)
export const isCloudDraft = computed(() => cloudZineId.value !== null)
const cloudVersion = ref<number>(1)
const cloudPublication = ref<Data.ZinePublication.Variants['forSharing'] | null>(null)
const saveStatus = ref<CloudSaveStatus>('idle')
const previewSignature = ref<string>()
const failedSave = ref<(PendingCloudDraftFailure & { expired?: boolean }) | null>(null)
const conflictInfo = ref<CloudConflictInfo | null>(null)
const isSaving = ref(false)
const isReplacing = ref(false)
const isStartingHandoff = ref(false)
const failedPreparation = ref<EditorIntent | null>(null)
const hasPendingHandoff = ref(false)

const syncedSrcToAsset = new Map<string, UploadedAssetInfo>()
let savedFonts = new Set<string>()
let cloudOwnerId: number | undefined
let needsVerification = false
let unconfirmedUpdate: {
  document: PortableDocument
  signature: string
  coverSignature: string
} | null = null
let uploadSession: string | undefined
let lastSavedSignature = ''
let lastSavedCoverSignature = ''
let autosaveTimer: number | null = null
let activeUpdate: AbortController | undefined
let activeSavePromise: Promise<boolean> | null = null
let cloudContextVersion = 0
let savingHandoff: ActiveHandoff | null = null
let creation: Creation | null = null

function confirmedFontIds(document: NonNullable<SaveResult['document']>) {
  return new Set(document.schemaVersion === 2 ? Object.keys(document.fonts) : [])
}

// Compare normalized fields including font notices. Image references already contain
// the verified hashes. Timestamps and generated image metadata can change on replay.
function savedContent(input: NonNullable<SaveResult['document']>) {
  const { metadata, print, pages } = ZineDocumentParser.parse({
    ...input,
    schemaVersion: 1,
  }).document
  const fonts = input.schemaVersion === 2 ? input.fonts : undefined
  return JSON.stringify([metadata.title, metadata.locale, print, pages, fonts])
}

async function lookupCreation(
  { key, userId }: Creation,
  signal?: AbortSignal
): Promise<SaveResult | null> {
  // flow-allow frontend.md: use fetch for an uncached 204 check that must reject redirects to login.
  const response = await fetch(
    client.urlFor('zine_creations.show', { key }, { qs: { expectedUserId: userId } }),
    {
      headers: buildJsonHeaders(),
      cache: 'no-store',
      redirect: 'error',
      signal,
    }
  )
  if (response.status === 204) return null
  if (!response.ok) throw await CloudRequestError.fromResponse(response, 'drafts')
  const { data } = (await response.json()) as { data: SaveResult }
  if (!data.document || data.created !== false) throw new Error('Invalid cloud creation response')
  return data
}

const computeCoverSignature = (state: ZineState): string =>
  JSON.stringify({
    style: state.pageStyles['front-cover'],
    elements: getPageElements(state, 'front-cover'),
  })

const computeDocumentSignature = (state: ZineState, preview = false): string =>
  JSON.stringify({
    title: state.documentMeta?.title ?? '',
    exportGuides: state.exportGuides,
    exportSafeMargins: state.exportSafeMargins,
    pageStyles: state.pageStyles,
    pageElementIds: state.pageElementIds,
    elements: preview ? Object.values(state.elements).map(beforeTextFit) : state.elements,
  })

class CloudRequestError extends Error {
  constructor(
    readonly quota: 'images' | null,
    readonly canUpgrade: boolean,
    readonly status: number,
    readonly resource: 'images' | 'drafts' | 'fonts',
    readonly missingImage = false,
    readonly conflict?: CloudConflictInfo
  ) {
    super(`Cloud save failed (${resource}, HTTP ${status})`)
  }

  static async fromResponse(response: Response, resource: CloudRequestError['resource']) {
    const body = await response.json().catch(() => null)
    const imageQuota = body?.code === 'E_ZINE_QUOTA_EXCEEDED' && body.quota === 'images'
    return new CloudRequestError(
      imageQuota ? 'images' : null,
      imageQuota && body.canUpgrade === true,
      response.status,
      body?.reason === 'missingFont' ? 'fonts' : resource,
      body?.reason === 'missingImage',
      response.status === 409
        ? {
            currentVersion: body?.currentVersion ?? cloudVersion.value + 1,
            updatedAt: body?.updatedAt ?? new Date().toISOString(),
          }
        : undefined
    )
  }
}

async function readCloudZine(id: number, signal?: AbortSignal) {
  // flow-allow frontend.md: uncached verification shares the abort signal of the guarded update.
  const response = await fetch(client.urlFor('zines.show', { id }), {
    headers: buildJsonHeaders(),
    cache: 'no-store',
    signal,
  })
  if (!response.ok) throw await CloudRequestError.fromResponse(response, 'drafts')
  const { data } = (await response.json()) as { data: Data.Zine.Variants['forRecovery'] }
  if (data.id !== id) throw new Error('Unexpected cloud fanzine')
  return data
}

async function releaseRejectedUploads(id: number, editor: string) {
  // All upload workers have settled. If offline, normal reservation expiry still applies.
  const path = client.urlFor('zine_upload_reservations.destroy', { zine_id: id, editor })
  // flow-allow frontend.md: release only this rejected batch without navigating or replacing editor props.
  await fetch(path, { method: 'DELETE', headers: buildJsonHeaders(), keepalive: true }).catch(
    () => {}
  )
}

const fontReleasePrefix = (userId: number) => `fanzines-font-release:${userId}:`

async function releaseCreationFonts({ key, userId }: Pick<Creation, 'key' | 'userId'>) {
  // A closing tab may go offline before the DELETE reaches the server. Keep
  // only the account and session IDs, never the document or any font data.
  const marker = fontReleasePrefix(userId) + key
  try {
    localStorage.setItem(marker, '1')
  } catch {
    // Storage may be disabled. Still attempt the release.
  }
  const path = client.urlFor(
    'zine_font_uploads.destroy',
    { session: key },
    {
      qs: { expectedUserId: userId },
    }
  )
  try {
    // flow-allow frontend.md: a closing tab needs a keepalive request without an Inertia visit.
    const response = await withDeadline(undefined, 5000, (signal) =>
      fetch(path, {
        method: 'DELETE',
        headers: buildJsonHeaders(),
        keepalive: true,
        redirect: 'error',
        signal,
      })
    )
    if (response.ok) localStorage.removeItem(marker)
  } catch {
    // An unsuccessful cleanup must not hide the original save error.
  }
}

async function retryFontReleases(userId: number) {
  const prefix = fontReleasePrefix(userId)
  let markers: string[]
  try {
    markers = Object.keys(localStorage).filter((key) => key.startsWith(prefix))
  } catch {
    return
  }
  for (const marker of markers) {
    const key = marker.slice(prefix.length)
    if (/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(key))
      await releaseCreationFonts({ userId, key })
  }
}

async function submitReplacement(id: number, version: number, form: FormData, signal: AbortSignal) {
  form.append('expectedVersion', String(version))
  try {
    // flow-allow frontend.md: keep the current canvas mounted until the versioned write is confirmed.
    const response = await fetch(client.urlFor('zines.update', { id }), {
      method: 'PATCH',
      signal,
      headers: buildJsonHeaders(),
      body: form,
    })
    if (!response.ok) throw await CloudRequestError.fromResponse(response, 'drafts')
    const { data } = (await response.json()) as { data: SaveResult }
    return data.id === id && data.version === version + 1
  } catch (error) {
    if (error instanceof CloudRequestError && error.status < 500) throw error
    // A lost response or a server error can follow a successful commit.
    return false
  }
}

async function computeAssetHash(bytes: Uint8Array): Promise<string | null> {
  if (!globalThis.crypto?.subtle) return null
  try {
    return await sha256Hex(bytes)
  } catch {
    return null
  }
}

async function postLocalAsset(
  rawBytes: Uint8Array<ArrayBuffer>,
  { userId, key, zineId, replacementVersion, source, signal }: UploadTarget
): Promise<UploadedAssetInfo> {
  const form = new FormData()
  form.append('expectedUserId', String(userId))
  form.append('file', new Blob([rawBytes]), 'image.png')
  form.append('uploadSession', key)
  if (zineId !== null) form.append('zineId', String(zineId))
  if (replacementVersion !== undefined)
    form.append('replacementVersion', String(replacementVersion))
  if (zineId === null && source) {
    form.append('source[id]', String(source.id))
    form.append('source[editor]', source.editor)
  }

  // flow-allow frontend.md: parallel binary uploads share the save's abort signal and return canonical image metadata.
  const upload = () =>
    fetch(client.urlFor('zine_assets.store'), {
      method: 'POST',
      signal,
      credentials: 'same-origin',
      headers: buildJsonHeaders(),
      body: form,
    })
  let response = await upload()
  if (response.status === 404 && form.has('source[id]') && creation?.key === key) {
    // The creator may have deleted the original to free space. Send the
    // tab's bytes under the same creation key without claiming source credit.
    creation.source = undefined
    form.delete('source[id]')
    form.delete('source[editor]')
    response = await upload()
  }
  if (!response.ok) throw await CloudRequestError.fromResponse(response, 'images')

  const { data } = (await response.json()) as {
    data: {
      sha256: string
      mimeType: ZineAssetRecord['mimeType']
      bytes: { raw: number }
      naturalWidth: number | null
      naturalHeight: number | null
    }
  }
  return {
    sha256: data.sha256,
    mimeType: data.mimeType,
    bytes: data.bytes.raw,
    ...(data.naturalWidth ? { naturalWidth: data.naturalWidth } : {}),
    ...(data.naturalHeight ? { naturalHeight: data.naturalHeight } : {}),
  }
}

function collectPendingAssetSrcs(snapshot: ZineState, assets: UploadTarget['assets']): string[] {
  const pending = new Set<string>()
  for (const pageId of PAGE_IDS) {
    for (const id of snapshot.pageElementIds[pageId] ?? []) {
      const src = getElementImageSrc(snapshot.elements[id])
      if (src === null || assets.has(src)) continue
      pending.add(src)
    }
  }
  return [...pending]
}

async function uploadPendingAssets(
  snapshot: ZineState,
  contextVersion: number,
  target: UploadTarget
): Promise<boolean> {
  const pendingSrcs = collectPendingAssetSrcs(snapshot, target.assets)
  if (pendingSrcs.length === 0) return contextVersion === cloudContextVersion

  const inFlightByHash = new Map<string, Promise<UploadedAssetInfo>>()
  let nextIndex = 0
  let hasError = false
  let firstError: unknown

  const runWorker = async () => {
    while (nextIndex < pendingSrcs.length) {
      if (hasError || contextVersion !== cloudContextVersion) return
      const src = pendingSrcs[nextIndex++]

      try {
        const rawBytes = await resolveBrowserAssetBytes(src, target.signal)
        if (hasError || contextVersion !== cloudContextVersion) return

        const hash = await computeAssetHash(rawBytes)
        if (hasError || contextVersion !== cloudContextVersion) return

        let uploadPromise = hash ? inFlightByHash.get(hash) : undefined
        if (!uploadPromise) {
          uploadPromise = postLocalAsset(rawBytes, target)
          if (hash) inFlightByHash.set(hash, uploadPromise)
        }

        const uploaded = await uploadPromise
        if (contextVersion !== cloudContextVersion) return
        target.assets.set(src, uploaded)
      } catch (error) {
        if (!hasError) {
          hasError = true
          firstError = error
        }
        return
      }
    }
  }

  const workerCount = Math.min(MAX_CONCURRENT_UPLOADS, pendingSrcs.length)
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()))

  if (contextVersion !== cloudContextVersion) return false
  if (hasError) throw firstError
  return true
}

function documentForm(
  doc: PortableDocument,
  preview: Awaited<ReturnType<typeof renderCoverPreview>>,
  session: string | undefined,
  attempt: Creation | null
) {
  const form = new FormData()
  if (session) form.append('uploadSession', session)
  if (attempt) {
    form.append('expectedUserId', String(attempt.userId))
    form.append('handoffKey', attempt.key)
    attempt.submitted = savedContent(doc)
  }
  form.append('title', doc.metadata.title)
  if (doc.metadata.locale) form.append('locale', doc.metadata.locale)
  form.append('document', JSON.stringify(doc))
  if (preview) {
    const ext = preview.mimeType === 'image/png' ? 'png' : 'webp'
    form.append('cover', new Blob([preview.bytes], { type: preview.mimeType }), `cover.${ext}`)
  }

  return form
}

function clearAutosaveTimer() {
  if (autosaveTimer === null || typeof window === 'undefined') return
  window.clearTimeout(autosaveTimer)
  autosaveTimer = null
}

function discardPendingHandoff() {
  const key = savingHandoff?.key
  if (!key) return
  savingHandoff = null
  hasPendingHandoff.value = false
  void clearPendingCloudDraft(false, key)
}

function resetCloudContext() {
  cloudContextVersion += 1
  previewSignature.value = undefined
  savedFonts.clear()
  cloudOwnerId = undefined
  needsVerification = false
  unconfirmedUpdate = null
  creation = null
  savingHandoff = null
  hasPendingHandoff.value = false
  isStartingHandoff.value = false
  failedPreparation.value = null
  clearAutosaveTimer()
  activeUpdate = undefined
  activeSavePromise = null
  isSaving.value = false
  isReplacing.value = false
  cloudZineId.value = null
  cloudVersion.value = 1
  cloudPublication.value = null
  saveStatus.value = 'idle'
  failedSave.value = null
  conflictInfo.value = null
  syncedSrcToAsset.clear()
  uploadSession = undefined
  lastSavedSignature = ''
  lastSavedCoverSignature = ''
}

registerZineSessionReset(resetCloudContext)

export function useCloudZine() {
  const { isEditingText } = useZineEditorView()
  const {
    state,
    hasPendingImages,
    hasPendingFont,
    loadDocument,
    captureSnapshot,
    rewriteImageSrcs,
    revokeSnapshotObjectUrls,
  } = useZineStore()
  const page = usePage()
  const editorUserId = page.props.user?.id
  const { t, locale, currentLocale } = useI18n()
  const toast = useZineToast()
  const inertiaRouter = useRouter()
  const { trackZineEvent, trackZineException } = useZineAnalytics()

  const hasUnpublishedChanges = computed(
    () =>
      Boolean(cloudPublication.value?.isPubliclyReadable) &&
      cloudVersion.value > cloudPublication.value!.publishedVersion
  )

  async function hydrateCloudZine(zine: Data.Zine.Variants['forEditor']) {
    resetCloudContext()
    cloudOwnerId = editorUserId

    const doc = zine.document as PortableDocument
    const hydrated = hydrateCloudDocument(zine)
    if (doc.schemaVersion === 2) {
      const context = cloudContextVersion
      hydrated.fonts = await loadDraftFonts(
        doc.fonts,
        (sha256) => client.urlFor('zine_draft_fonts.show', { zine_id: zine.id, sha256 }),
        () => context === cloudContextVersion
      )
      if (context !== cloudContextVersion) return
      savedFonts = confirmedFontIds(doc)
    }
    const assetUrls = zine.assetUrls ?? {}
    for (const [assetId, url] of Object.entries(assetUrls)) {
      const record = doc.assets?.[assetId]
      syncedSrcToAsset.set(url, {
        sha256: assetId,
        mimeType: record?.mimeType ?? 'image/png',
        bytes: record?.bytes ?? 1,
        ...(record?.naturalWidth ? { naturalWidth: record.naturalWidth } : {}),
        ...(record?.naturalHeight ? { naturalHeight: record.naturalHeight } : {}),
      })
    }

    loadDocument(hydrated)
    setSignedImageUrls(zine)
    void ensureZineFontsLoaded(Object.values(state.value.elements))

    cloudZineId.value = zine.id
    cloudVersion.value = zine.version
    cloudPublication.value = zine.publication ?? null
    conflictInfo.value = null
    failedSave.value = null
    lastSavedSignature = computeDocumentSignature(state.value)
    lastSavedCoverSignature = computeCoverSignature(state.value)
    saveStatus.value = 'saved'
  }

  function setTitle(nextTitle: string) {
    if (!state.value.documentMeta) {
      state.value.documentMeta = { title: nextTitle, createdAt: null }
    } else {
      state.value.documentMeta.title = nextTitle
    }
  }

  function startCloudPreview() {
    if (!editorUserId || isCloudDraft.value) return
    previewSignature.value = computeDocumentSignature(state.value, true)
  }

  // Whole-project Undo must reuse the key even when the server committed
  // the first save but the response never reached this tab.
  function captureFirstSave() {
    const preview = previewSignature.value
    const attempt = creation
    const failure = failedSave.value
    const assets = new Map(syncedSrcToAsset)
    return () => {
      previewSignature.value = preview
      if (!attempt) return
      creation = attempt
      uploadSession = attempt.key
      for (const [src, asset] of assets) syncedSrcToAsset.set(src, asset)
      failedSave.value = failure ?? { quota: null, canUpgrade: false, asCopy: false }
      saveStatus.value = 'error'
    }
  }

  function workInFileOnly() {
    if (previewSignature.value === undefined) return
    clearAutosaveTimer()
    previewSignature.value = undefined
    saveStatus.value = 'idle'
  }

  function markDirtyAndScheduleAutosave() {
    if (isSaving.value || conflictInfo.value || failedSave.value) return
    clearAutosaveTimer()
    if (!isCloudDraft.value) {
      if (previewSignature.value === undefined) return
      if (computeDocumentSignature(state.value, true) === previewSignature.value) {
        saveStatus.value = 'idle'
        return
      }
    } else if (computeDocumentSignature(state.value) === lastSavedSignature) {
      saveStatus.value = 'saved'
      return
    }
    saveStatus.value = 'dirty'
    if (!navigator.onLine || hasPendingFont.value) return
    if (typeof window !== 'undefined') {
      autosaveTimer = window.setTimeout(() => {
        autosaveTimer = null
        void saveToCloud({ silent: true })
      }, AUTOSAVE_DELAY_MS)
    }
  }

  async function buildCloudDocumentPayload(
    snapshot: ZineState,
    contextVersion: number,
    target: UploadTarget
  ): Promise<PortableDocument | null> {
    const ready = await uploadPendingAssets(snapshot, contextVersion, target)
    if (!ready || contextVersion !== cloudContextVersion) return null

    const { document, fonts } = await buildZineDocumentFromState(
      snapshot,
      async (src, meta) => {
        const uploaded = target.assets.get(src)
        if (!uploaded) {
          throw new Error('Expected asset to be uploaded before serializing cloud document')
        }
        const fileName = sanitizeBasename(meta.fileName)
        return {
          id: uploaded.sha256,
          path: `assets/${uploaded.sha256}.${getCanonicalAssetExtension(uploaded.mimeType)}`,
          mimeType: uploaded.mimeType,
          bytes: uploaded.bytes,
          ...(uploaded.naturalWidth ? { naturalWidth: uploaded.naturalWidth } : {}),
          ...(uploaded.naturalHeight ? { naturalHeight: uploaded.naturalHeight } : {}),
          ...(fileName ? { fileName } : {}),
        }
      },
      { locale: locale.value }
    )
    // Compare the local document with an acknowledged creation without sending its bytes again.
    if (target.replay) return document
    for (const font of fonts) {
      if (target.zineId && savedFonts.has(font.ref.slice(3))) continue
      if (contextVersion !== cloudContextVersion || privateTabLocked.value) return null
      const form = new FormData()
      form.set('expectedUserId', String(target.userId))
      form.set('uploadSession', target.key)
      form.set('file', new Blob([font.data]), font.record.path.slice(6))
      // flow-allow frontend.md: send one binary at a time under the multipart limit, sharing the save's cancellation signal.
      const response = await fetch(client.urlFor('zine_font_uploads.store'), {
        method: 'POST',
        signal: target.signal,
        headers: buildJsonHeaders(),
        body: form,
      }).catch(() => {
        throw new CloudRequestError(null, false, 0, 'fonts')
      })
      if (!response.ok) throw await CloudRequestError.fromResponse(response, 'fonts')
    }
    return document
  }

  // The active canvas can still be saving. Keep the import's uploads and key
  // separate until the creator can switch to a confirmed copy.
  function prepareCloudImport(document: HydratedZineDocument, userId: number) {
    // flow-allow cryptography.md: the browser needs a new key for each deliberate import.
    const key = crypto.randomUUID()
    const attempt: Creation = { key, userId, attached: false }
    const assets = new Map<string, UploadedAssetInfo>()
    const snapshot: ZineState = {
      ...document,
      selectedPageId: 'front-cover',
      selectedElementId: null,
      previewGuides: true,
    }
    const context = cloudContextVersion

    return async (signal: AbortSignal) => {
      if (!navigator.onLine || privateTabLocked.value)
        return { error: t('editor.file.importFailed') }
      try {
        let result = attempt.submitted ? await lookupCreation(attempt, signal) : null
        if (!result) {
          const doc = await buildCloudDocumentPayload(snapshot, context, {
            userId,
            key,
            assets,
            zineId: null,
            signal,
          })
          if (!doc) return
          const preview = await renderCoverPreview(snapshot)
          if (signal.aborted || context !== cloudContextVersion || privateTabLocked.value) return
          // flow-allow frontend.md: a multipart creation must leave the current editor mounted until confirmed.
          const response = await fetch(client.urlFor('zines.store'), {
            method: 'POST',
            signal,
            headers: buildJsonHeaders(),
            body: documentForm(doc, preview, key, attempt),
          })
          if (!response.ok) throw await CloudRequestError.fromResponse(response, 'drafts')
          result = ((await response.json()) as { data: SaveResult }).data
        }
        if (context !== cloudContextVersion || privateTabLocked.value) return
        if (
          result.created === false &&
          (!result.document || savedContent(result.document) !== attempt.submitted)
        ) {
          return { error: t('editor.file.importChanged'), retry: false }
        }

        return {
          attach() {
            cloudOwnerId = userId
            cloudZineId.value = result.id
            cloudVersion.value = result.version
            cloudPublication.value = result.publication ?? null
            uploadSession = key
            for (const [src, info] of assets) syncedSrcToAsset.set(src, info)
            lastSavedSignature = computeDocumentSignature(state.value)
            lastSavedCoverSignature = computeCoverSignature(state.value)
            saveStatus.value = 'saved'
            updateBrowserUrlToDraft(result.id)
          },
        }
      } catch (error) {
        if (error instanceof CloudRequestError) {
          if (error.missingImage) assets.clear()
          if (error.quota === 'images') return { error: t('zines.recovery.imageLimit') }
          if (error.status === 429) return { error: t('editor.file.importThrottled') }
          if ([401, 403, 419].includes(error.status))
            return { error: t('zines.recovery.accountChanged') }
          if (error.resource === 'images') return { error: t('zines.errors.uploadFailed') }
        }
        return { error: t('editor.file.importFailed') }
      }
    }
  }

  function detachCloudDraft() {
    discardPendingHandoff()
    resetCloudContext()
    const editor = currentLocale.value?.isDefault
      ? client.urlFor('editor')
      : client.urlFor('localized.editor', { locale: locale.value })
    window.history.replaceState({}, '', editor)
  }

  function updateBrowserUrlToDraft(zineId: number) {
    if (typeof window === 'undefined') return
    const targetPath = currentLocale.value?.isDefault
      ? `/zines/${zineId}/edit`
      : `/${locale.value}/zines/${zineId}/edit`
    if (window.location.pathname === targetPath) return
    // Clear Inertia's /editor history payload so browser Back fetches the saved draft from the server.
    window.history.replaceState({ refreshCloudDraft: true }, '', targetPath)
  }

  async function connectionChanged(offline: boolean) {
    clearAutosaveTimer()
    if (!isCloudDraft.value) {
      // Reconnecting may resume an edit, but cannot select a destination.
      if (!offline && previewSignature.value !== undefined) markDirtyAndScheduleAutosave()
      return
    }
    needsVerification = true
    if (offline || privateTabLocked.value) {
      activeUpdate?.abort()
      return
    }
    const context = cloudContextVersion
    if (activeSavePromise) await activeSavePromise
    if (context !== cloudContextVersion) return
    if (
      (savingHandoff && failedSave.value) ||
      failedSave.value?.asCopy ||
      failedSave.value?.quota ||
      conflictInfo.value
    ) {
      // Recheck identity without replaying a creation or a rejected save.
      await verifyPrivateTab()
      return
    }
    await saveToCloud({ silent: true })
  }

  async function replaceFromFile(
    attempt: CloudReplacement
  ): Promise<'saved' | ReplacementError | undefined> {
    const id = cloudZineId.value
    const owner = cloudOwnerId
    const context = cloudContextVersion
    const version = cloudVersion.value
    if (
      !id ||
      !owner ||
      privateTabLocked.value ||
      !navigator.onLine ||
      isSaving.value ||
      saveStatus.value !== 'saved' ||
      hasPendingImages.value
    )
      return

    clearAutosaveTimer()
    needsVerification = true
    isReplacing.value = true
    isSaving.value = true
    activeUpdate = new AbortController()
    const { signal } = activeUpdate
    const incoming = attempt.file.document
    try {
      // Verify ownership and the base version before sending any image bytes.
      const current = await readCloudZine(id, signal)
      if (context !== cloudContextVersion) return
      if (signal.aborted) return attempt.submitted ? 'unknown' : 'failed'
      let confirmed = false
      let latest = current
      if (!attempt.submitted) {
        if (current.version !== version) return 'conflict'
        const assets = new Map<string, UploadedAssetInfo>()
        const snapshot = { ...state.value, ...incoming, documentMeta: state.value.documentMeta }
        const doc = await buildCloudDocumentPayload(snapshot, context, {
          userId: owner,
          get key() {
            // flow-allow cryptography.md: only this replacement's uploads may be released on rejection.
            return (attempt.uploadSession ??= crypto.randomUUID())
          },
          zineId: id,
          replacementVersion: version,
          assets,
          signal,
        })
        if (!doc || context !== cloudContextVersion) return
        const preview = await renderCoverPreview(snapshot)
        if (context !== cloudContextVersion || signal.aborted) return
        const form = documentForm(doc, preview, attempt.uploadSession, null)
        confirmed = await submitReplacement(id, version, form, signal)
        attempt.submitted = { document: doc, assets }
        if (!confirmed) latest = await readCloudZine(id, signal)
      }

      if (context !== cloudContextVersion || privateTabLocked.value) return
      if (!confirmed && latest.version === version) {
        // The first PATCH may still be in flight. Either write can win, but
        // only at the original version. Reconcile again if the first wins.
        const preview = await renderCoverPreview({ ...state.value, ...incoming })
        if (context !== cloudContextVersion || signal.aborted) return 'unknown'
        const form = documentForm(attempt.submitted.document, preview, attempt.uploadSession, null)
        confirmed = await submitReplacement(id, version, form, signal).catch(() => false)
        if (!confirmed) latest = await readCloudZine(id, signal)
      }
      if (context !== cloudContextVersion || privateTabLocked.value) return
      if (!confirmed) {
        if (latest.version === version) return 'unknown'
        if (
          latest.version !== version + 1 ||
          savedContent(latest.document) !== savedContent(attempt.submitted.document)
        ) {
          attempt.submitted = undefined
          return 'conflict'
        }
      }
      const { title, createdAt } = attempt.submitted.document.metadata
      loadDocument({ ...incoming, documentMeta: { title, createdAt } })
      void ensureZineFontsLoaded(Object.values(state.value.elements))
      syncedSrcToAsset.clear()
      for (const [src, info] of attempt.submitted.assets) syncedSrcToAsset.set(src, info)
      uploadSession = attempt.uploadSession
      savedFonts.clear()
      cloudVersion.value = version + 1
      lastSavedSignature = computeDocumentSignature(state.value)
      lastSavedCoverSignature = computeCoverSignature(state.value)
      needsVerification = false
      attempt.uploadSession = undefined
      return 'saved'
    } catch (error) {
      if (context !== cloudContextVersion) return
      if (error instanceof CloudRequestError) {
        if ([401, 403, 404, 419].includes(error.status)) {
          await verifyPrivateTab()
          return attempt.submitted ? 'unknown' : 'failed'
        }
        if (error.status === 409) return 'conflict'
        if (error.quota === 'images') return 'quota'
        if (error.resource === 'images' || error.missingImage) return 'image'
      }
      return attempt.submitted ? 'unknown' : 'failed'
    } finally {
      if (attempt.uploadSession && !attempt.submitted) {
        await releaseRejectedUploads(id, attempt.uploadSession)
        attempt.uploadSession = undefined
      }
      if (context === cloudContextVersion) {
        isReplacing.value = false
        isSaving.value = false
        activeUpdate = undefined
      }
    }
  }

  function fontBlocksCloudSave(silent = false) {
    if (!hasPendingFont.value) return false
    if (!silent) toast.add({ color: 'warning', title: t('editor.file.errors.fontLoading') })
    return true
  }

  async function saveToCloud(
    options: { silent?: boolean; forceNew?: boolean; mode?: CloudSaveMode } = {}
  ): Promise<boolean> {
    const autosave = options.silent && !options.mode
    if (fontBlocksCloudSave(autosave)) return false
    if (isReplacing.value) return false
    const contextVersion = cloudContextVersion
    while (activeSavePromise) {
      const previousResult = await activeSavePromise
      if (contextVersion !== cloudContextVersion || !previousResult) return false
      if (fontBlocksCloudSave(autosave)) return false
      if (!options.forceNew && computeDocumentSignature(state.value) === lastSavedSignature) {
        return true
      }
    }

    const asCopy = options.forceNew === true
    if (privateTabLocked.value) return false
    // The canvas contains placeholder text until the inline editor commits.
    if (
      previewSignature.value !== undefined &&
      options.silent &&
      !options.mode &&
      (!navigator.onLine || isEditingText.value)
    )
      return false
    if (isCloudDraft.value && !navigator.onLine) {
      if (options.silent || asCopy) return false
      // Retry can probe the server even when the browser still reports offline.
      needsVerification = true
    }
    if (conflictInfo.value && !asCopy) return false

    clearAutosaveTimer()
    const mode: CloudSaveMode =
      options.mode ?? (asCopy ? 'copy' : options.silent ? 'auto' : 'manual')
    if (mode !== 'auto' && !savingHandoff) trackZineEvent('zine_cloud_save_requested', { mode })

    const run = async (): Promise<boolean> => {
      if (isCloudDraft.value) activeUpdate = new AbortController()
      const signal = activeUpdate?.signal
      previewSignature.value = undefined
      isSaving.value = true
      saveStatus.value = 'saving'
      failedSave.value = null

      let releaseAssets: (() => void) | undefined
      let pendingFonts: Creation | undefined
      const releaseOnClose = () => {
        if (pendingFonts) void releaseCreationFonts(pendingFonts)
      }
      try {
        if (cloudZineId.value && needsVerification && asCopy) {
          // A copy needs the original owner, even if the original was deleted elsewhere.
          const session = await verifyPrivateTab(signal)
          if (contextVersion !== cloudContextVersion) return false
          signal?.throwIfAborted()
          if (session?.error) throw await CloudRequestError.fromResponse(session.error, 'drafts')
          if (!session?.userId || session.userId !== cloudOwnerId) {
            throw new Error('Cannot verify cloud owner')
          }
        } else if (cloudZineId.value && needsVerification) {
          const data = await readCloudZine(cloudZineId.value, signal)
          if (contextVersion !== cloudContextVersion) return false
          signal?.throwIfAborted()
          needsVerification = false
          // Undo can return the canvas to the old signature even though the
          // dropped PATCH committed. Establish the base before checking the canvas.
          if (
            unconfirmedUpdate &&
            data.version === cloudVersion.value + 1 &&
            savedContent(data.document) === savedContent(unconfirmedUpdate.document)
          ) {
            savedFonts = confirmedFontIds(data.document)
            cloudVersion.value = data.version
            lastSavedSignature = unconfirmedUpdate.signature
            lastSavedCoverSignature = unconfirmedUpdate.coverSignature
            unconfirmedUpdate = null
          }
          if (data.version !== cloudVersion.value) {
            conflictInfo.value = { currentVersion: data.version, updatedAt: data.updatedAt }
            saveStatus.value = 'conflict'
            return false
          }
          // A delayed PATCH may still reach the unchanged base. Save Undo with
          // the original version guard so the delayed write cannot overwrite it.
          if (
            !unconfirmedUpdate &&
            !hasPendingFont.value &&
            computeDocumentSignature(state.value) === lastSavedSignature
          ) {
            creation = null
            saveStatus.value = 'saved'
            return true
          }
        }

        // A selection can start or finish while owner verification is in flight.
        if (fontBlocksCloudSave(autosave)) {
          saveStatus.value = 'dirty'
          return false
        }
        const snapshot = { ...state.value, ...captureSnapshot() }
        // The picker can release a face while this save still needs it for the cover.
        releaseAssets = retainExportAssets(snapshot)
        let snapshotSig = computeDocumentSignature(snapshot)
        let coverSig = computeCoverSignature(snapshot)
        const creatingNew = asCopy || cloudZineId.value === null
        const targetZineId = cloudZineId.value
        const expectedVersion = cloudVersion.value
        const needsCover = creatingNew || coverSig !== lastSavedCoverSignature
        const ownerId = cloudOwnerId ?? editorUserId
        if (!ownerId) throw new Error('Missing cloud editor account')
        if (creatingNew && (!creation || creation.attached)) {
          // flow-allow cryptography.md: browser UUIDs must be available before the first network request.
          const key = (targetZineId === null && savingHandoff?.key) || crypto.randomUUID()
          const source =
            targetZineId && uploadSession && conflictInfo.value
              ? { id: targetZineId, editor: uploadSession }
              : undefined
          creation = { key, userId: savingHandoff?.userId ?? ownerId, attached: false, source }
          // The source's verified hashes cannot authorize files in a new destination.
          uploadSession = key
          syncedSrcToAsset.clear()
        }
        // Saving to the original abandons a failed copy. A follow-up PATCH
        // still belongs to the creation until it confirms the latest edits.
        if (!creatingNew && creation && !creation.attached) {
          creation = null
          uploadSession = undefined
          syncedSrcToAsset.clear()
        }
        const attempt = creatingNew ? creation : null

        const committed = attempt ? await lookupCreation(attempt, signal) : null
        if (contextVersion !== cloudContextVersion) return false
        signal?.throwIfAborted()
        // On a Google reload the validated sign-in snapshot is the only known
        // base. Never send new uploads under an already committed creation key.
        const priorContent = attempt?.submitted ?? savingHandoff?.original
        if (attempt && !committed && snapshot.fonts?.length) {
          await retryFontReleases(attempt.userId)
          if (contextVersion !== cloudContextVersion) return false
          signal?.throwIfAborted()
          // A first save has no draft URL. Keep the original account and session
          // even if the editor is replaced before the uploads finish.
          pendingFonts = attempt
          window.addEventListener('pagehide', releaseOnClose)
        }
        // New images belong in the version-checked follow-up, never in a stale retry.
        const deferUploads =
          committed && collectPendingAssetSrcs(snapshot, syncedSrcToAsset).length > 0
        const doc = deferUploads
          ? null
          : await buildCloudDocumentPayload(snapshot, contextVersion, {
              userId: attempt?.userId ?? ownerId,
              replay: Boolean(committed),
              get key() {
                // flow-allow cryptography.md: each browser tab needs a key only when uploading an asset.
                return (uploadSession ??= crypto.randomUUID())
              },
              zineId: creatingNew ? null : targetZineId,
              // An edit can replace an image in a single save. The versioned PATCH
              // checks final usage after releasing images no longer in the document.
              replacementVersion: creatingNew ? undefined : expectedVersion,
              get source() {
                // A previous upload may have discovered that the original was deleted.
                return attempt?.source
              },
              assets: syncedSrcToAsset,
              signal,
            })
        if (contextVersion !== cloudContextVersion) return false

        let result = committed
        if (!result) {
          if (!doc) return false
          const preview = needsCover ? await renderCoverPreview(snapshot) : null
          if (contextVersion !== cloudContextVersion) return false

          signal?.throwIfAborted()
          const form = documentForm(doc, preview, uploadSession, attempt)
          if (!creatingNew) form.append('expectedVersion', String(expectedVersion))

          if (!creatingNew) {
            unconfirmedUpdate = { document: doc, signature: snapshotSig, coverSignature: coverSig }
          }
          const response = await fetch(creatingNew ? '/zines' : `/zines/${targetZineId}`, {
            method: creatingNew ? 'POST' : 'PATCH',
            signal,
            credentials: 'same-origin',
            headers: buildJsonHeaders(),
            body: form,
          })
          if (response.ok) pendingFonts = undefined
          if (contextVersion !== cloudContextVersion) return false

          if (!creatingNew && response.status >= 400 && response.status < 500) {
            unconfirmedUpdate = null
          }
          if (!response.ok) throw await CloudRequestError.fromResponse(response, 'drafts')

          const json = (await response.json()) as { data: SaveResult }
          if (contextVersion !== cloudContextVersion) return false
          result = json.data
        }

        unconfirmedUpdate = null
        const replay = result.created === false
        if (replay && !result.document) throw new Error('Missing committed cloud document')
        const remoteContent = result.document && savedContent(result.document)
        const matchesSnapshot = !replay || (doc && savedContent(doc) === remoteContent)
        if (attempt) {
          attempt.attached = true
          cloudOwnerId = attempt.userId
          needsVerification = false
          cloudZineId.value = result.id
          cloudPublication.value = result.publication ?? null
          updateBrowserUrlToDraft(result.id)
        }

        if (!matchesSnapshot && (result.version !== 1 || remoteContent !== priorContent)) {
          conflictInfo.value = {
            currentVersion: result.version,
            updatedAt: result.updatedAt.raw ?? new Date().toISOString(),
          }
          trackZineEvent('zine_cloud_save_failed', { mode, reason: 'conflict' })
          saveStatus.value = 'conflict'
          return false
        }

        if (creatingNew || mode !== 'auto') {
          trackZineEvent('zine_cloud_save_succeeded', {
            mode,
            created: creatingNew,
            handoff: Boolean(savingHandoff),
          })
        }
        cloudVersion.value = result.version

        let rewroteSnapshotAssets = false
        const savedDocument = result.document ?? doc!
        savedFonts = confirmedFontIds(savedDocument)
        const savedAssetIds = new Set(Object.keys(savedDocument.assets))
        if (savedAssetIds.size > 0) {
          const rewriteUrl = (src: string) => rewriteCloudAssetUrl(src, result.id, savedAssetIds)
          rewriteImageSrcs(rewriteUrl)
          const replacedInSnapshot = rewriteElementsImageSrcs(snapshot.elements, rewriteUrl)
          rewriteSyncedAssetUrls(syncedSrcToAsset, rewriteUrl)
          if (replacedInSnapshot.size > 0) {
            rewroteSnapshotAssets = true
            snapshotSig = computeDocumentSignature(snapshot)
            coverSig = computeCoverSignature(snapshot)
          }
        }

        conflictInfo.value = null
        lastSavedSignature = matchesSnapshot ? snapshotSig : ''
        if (!matchesSnapshot || needsCover || rewroteSnapshotAssets) {
          lastSavedCoverSignature = matchesSnapshot ? coverSig : ''
        }

        const editedDuringSave = computeDocumentSignature(state.value) !== lastSavedSignature
        if (!editedDuringSave) creation = null
        saveStatus.value = editedDuringSave ? 'dirty' : 'saved'
        if (!options.silent && !editedDuringSave) {
          toast.add({ title: creatingNew ? t('zines.toast.savedNew') : t('zines.toast.saved') })
        }
        return true
      } catch (error) {
        if (pendingFonts) {
          await releaseCreationFonts(pendingFonts)
          pendingFonts = undefined
        }
        if (contextVersion !== cloudContextVersion) return false
        if (error instanceof CloudRequestError && error.conflict) {
          conflictInfo.value = error.conflict
          trackZineEvent('zine_cloud_save_failed', { mode, reason: 'conflict' })
          saveStatus.value = 'conflict'
          return false
        }
        const quota = error instanceof CloudRequestError ? error.quota : null
        if (quota && !asCopy && cloudZineId.value && uploadSession) {
          // A rejected edit must not consume the next replacement's staging space.
          await releaseRejectedUploads(cloudZineId.value, uploadSession)
          if (contextVersion !== cloudContextVersion) return false
          uploadSession = undefined
        }
        const canUpgrade = error instanceof CloudRequestError && error.canUpgrade
        const accountChanged = Boolean(
          creation && error instanceof CloudRequestError && [401, 403].includes(error.status)
        )
        const imageFailure =
          error instanceof CloudRequestError &&
          !accountChanged &&
          (error.resource === 'images' || error.missingImage)
        // A pending file or an undo image may have expired since the last attempt.
        if (error instanceof CloudRequestError && error.missingImage) syncedSrcToAsset.clear()
        const nextFailure: PendingCloudDraftFailure = {
          quota,
          canUpgrade,
          asCopy,
          accountChanged,
          imageFailure,
          fontFailure: error instanceof CloudRequestError && error.resource === 'fonts',
        }
        // A dropped response is also a known failure. Even during a manual
        // retry, reload must not start another upload.
        if (savingHandoff?.key) {
          await updatePendingCloudDraft(savingHandoff.key, {
            userId: savingHandoff.userId,
            status: 'failed',
            failedSave: nextFailure,
          }).catch(() => false)
          if (contextVersion !== cloudContextVersion) return false
        }
        if (isCloudDraft.value) needsVerification = true
        if (
          isCloudDraft.value &&
          error instanceof CloudRequestError &&
          [403, 404].includes(error.status)
        ) {
          await verifyPrivateTab()
          if (contextVersion !== cloudContextVersion) return false
        }
        failedSave.value = {
          ...nextFailure,
          expired:
            isCloudDraft.value &&
            error instanceof CloudRequestError &&
            [401, 419].includes(error.status),
        }
        trackZineEvent('zine_cloud_save_failed', { mode, reason: quota ? 'quota' : 'other' })
        if (quota) {
          trackZineEvent('quota_reached', { quota, can_upgrade: canUpgrade })
        } else if (!signal?.aborted && !failedSave.value.expired) {
          trackZineException(error, {
            error_source: 'cloud_save',
            mode,
            ...(error instanceof CloudRequestError
              ? { status_code: error.status, resource: error.resource }
              : {}),
          })
        }
        saveStatus.value = 'error'
        return false
      } finally {
        window.removeEventListener('pagehide', releaseOnClose)
        // A project switch can return early without throwing.
        if (pendingFonts) await releaseCreationFonts(pendingFonts)
        releaseAssets?.()
        if (contextVersion === cloudContextVersion) {
          isSaving.value = false
          activeUpdate = undefined
          activeSavePromise = null
        }
      }
    }

    activeSavePromise = run()
    const ok = await activeSavePromise
    if (contextVersion !== cloudContextVersion) return false
    if (
      ok &&
      !isEditingText.value &&
      computeDocumentSignature(state.value) !== lastSavedSignature &&
      saveStatus.value !== 'conflict'
    ) {
      return saveToCloud({ silent: options.silent })
    }
    return ok
  }

  async function prepareGuestSignInHandoff(intent: EditorIntent) {
    if (typeof window === 'undefined' || isStartingHandoff.value || fontBlocksCloudSave()) return
    // The guest sign-in handoff still requires a file backup for bundled faces.
    if (state.value.fonts?.length) {
      toast.add({ color: 'warning', title: t('editor.file.errors.fontsLocalOnly') })
      return
    }
    if (hasPendingImages.value) {
      toast.add({ color: 'warning', title: t('editor.file.errors.imagesLoading') })
      return
    }
    const contextVersion = cloudContextVersion
    failedPreparation.value = null
    isStartingHandoff.value = true
    trackZineEvent('zine_cloud_save_requested', { intent, mode: 'guest' })

    try {
      const snapshot = { ...state.value, ...captureSnapshot() }
      const packed = await packZineStateToBytes(snapshot, { locale: locale.value }).finally(
        retainSnapshotObjectUrls(snapshot)
      )
      if (contextVersion !== cloudContextVersion) return
      const handoffKey = await savePendingCloudDraft(packed.bytes, intent)
      if (contextVersion !== cloudContextVersion) return
      trackZineEvent('sign_in_started', { intent })
      const stopHandoff = () => {
        isStartingHandoff.value = false
      }
      inertiaRouter.post(
        { route: 'social_auth.redirect', routeParams: { provider: 'google' } },
        { next: 'editor', locale: locale.value, handoffKey },
        { onFinish: stopHandoff, onCancel: stopHandoff }
      )
    } catch (error) {
      if (contextVersion !== cloudContextVersion) return
      isStartingHandoff.value = false
      failedPreparation.value = intent
      trackZineException(error, { error_source: 'guest_handoff_prepare', intent })
      if (error instanceof FanzineFileError) {
        toast.add({ color: 'error', title: t(exportErrorKey(error)) })
      }
    }
  }

  async function openRemix({ bytes, intent }: Remix): Promise<ConsumedHandoff | null> {
    const contextVersion = cloudContextVersion
    try {
      const hydrated = await hydrateUnpackedFanzineInBrowser(await unpackFanzineArchive(bytes))
      if (contextVersion !== cloudContextVersion) {
        revokeSnapshotObjectUrls(hydrated)
        return null
      }
      loadDocument(hydrated)
      void ensureZineFontsLoaded(Object.values(state.value.elements))
      toast.add({ title: t('reader.remixLoaded') })
      return { kind: 'remix', intent }
    } catch (error) {
      trackZineException(error, { error_source: 'guest_handoff_consume', intent })
      return { kind: 'remixFailed' }
    }
  }

  async function consumePendingHandoff(options: {
    editorSignIn: Data.FlashMessages['editorSignIn']
    remix: boolean
    userId?: number
  }): Promise<ConsumedHandoff | null> {
    const contextVersion = cloudContextVersion
    if (options.remix) {
      const remix = takeRemix(page.props)
      return remix ? openRemix(remix) : { kind: 'remixFailed' }
    }

    const signIn = options.editorSignIn
    const returning = signIn === true ? { key: undefined, userId: options.userId } : signIn
    const pending = await loadHandoffAndClaimRemix(
      page.props.browserDraftDeadline?.raw ?? 0,
      options.userId,
      returning
    ).catch(() => null)
    if (contextVersion !== cloudContextVersion) return null
    if (pending === 'expired') {
      toast.add({ color: 'warning', title: t('zines.errors.handoffExpired') })
      return null
    }
    if (!pending) {
      if (returning) toast.add({ color: 'warning', title: t('zines.errors.handoffUnavailable') })
      return null
    }

    // A previous reader could pack a private preview without recording the owner.
    // Only the reader can check access again after an account change.
    if (pending.intent === 'owner_remix' && !pending.userId) return { kind: 'remixFailed' }

    // The old fixed key has no originating tab or account. Never auto-upload it.
    if (pending.legacy) {
      if (!window.confirm(t('zines.local.legacy'))) return null
      try {
        await validateEditableArchive(pending.bytes)
        if (contextVersion !== cloudContextVersion) return null
        triggerBlobDownload(
          new Blob([pending.bytes], { type: 'application/vnd.fanzines+zip' }),
          'recovery.fanzine'
        )
        // A canceled download must leave this recovery copy available until expiry.
        toast.add({
          title: t('editor.file.exportSuccess'),
          description: t('zines.local.checkDownload'),
          duration: 0,
          actions: [
            {
              label: t('editor.file.leave.confirm'),
              onClick: () => clearPendingCloudDraft(true),
            },
          ],
        })
      } catch (error) {
        toast.add({
          color: 'error',
          title: t('editor.file.errors.exportTitle'),
          description: t(exportErrorKey(error)),
        })
      }
      return null
    }

    if (pending.intent === 'remix' || pending.intent === 'owner_remix') {
      return openRemix({ bytes: pending.bytes, intent: pending.intent })
    }

    if (!pending.key) return null
    const sameUser = options.userId !== undefined && pending.userId === options.userId
    if (returning) {
      // Only a snapshot from the previous editor may use an unkeyed callback.
      if (!returning.key && pending.status === 'signing-in') return null
      if (pending.userId !== undefined || (returning.userId ?? undefined) !== options.userId)
        return null
    } else if (!sameUser || (pending.status !== 'uploading' && pending.status !== 'failed')) {
      return null
    }
    const restoreFailed = pending.status === 'failed'

    try {
      const unpacked = await unpackFanzineArchive(pending.bytes)
      const hydrated = await hydrateUnpackedFanzineInBrowser(unpacked)
      if (contextVersion !== cloudContextVersion) return null

      if (returning && options.userId) {
        const claimed = await updatePendingCloudDraft(pending.key, {
          userId: options.userId,
          status: 'uploading',
        })
        if (contextVersion !== cloudContextVersion) return null
        if (!claimed) {
          toast.add({ color: 'warning', title: t('zines.errors.handoffUnavailable') })
          return null
        }
      }

      loadDocument(hydrated)
      void ensureZineFontsLoaded(Object.values(state.value.elements))
      if (!options.userId || unpacked.document.schemaVersion === 2) {
        if (options.userId)
          toast.add({ color: 'warning', title: t('editor.file.errors.fontsLocalOnly') })
        await clearPendingCloudDraft(false, pending.key)
        return { kind: 'cancelled' }
      }

      savingHandoff = {
        original: savedContent(unpacked.document),
        key: pending.key,
        userId: options.userId,
      }
      hasPendingHandoff.value = true

      if (restoreFailed) {
        failedSave.value =
          pending.failedSave && pending.failedSave.quota !== 'drafts'
            ? pending.failedSave
            : { quota: null, canUpgrade: false, asCopy: true }
        saveStatus.value = 'error'
      }
      return { kind: 'cloud', intent: pending.intent }
    } catch (error) {
      trackZineException(error, { error_source: 'guest_handoff_consume', intent: pending.intent })
      toast.add({ color: 'error', title: t('zines.errors.handoffUnavailable') })
      return null
    }
  }

  return {
    cloudZineId,
    cloudVersion,
    cloudPublication,
    isCloudDraft,
    hasUnpublishedChanges,
    saveStatus,
    failedSave,
    conflictInfo,
    isSaving,
    isReplacing,
    replaceFromFile,
    isStartingHandoff,
    failedPreparation,
    hasPendingHandoff,
    hydrateCloudZine,
    prepareCloudImport,
    detachCloudDraft,
    resetCloudContext,
    setTitle,
    startCloudPreview,
    captureFirstSave,
    workInFileOnly,
    isCloudPreview: computed(() => previewSignature.value !== undefined),
    markDirtyAndScheduleAutosave,
    connectionChanged,
    saveToCloud,
    prepareGuestSignInHandoff,
    consumePendingHandoff,
    discardPendingHandoff,
    setPublication: (pub: Data.ZinePublication.Variants['forSharing'] | null) => {
      cloudPublication.value = pub
    },
  }
}
