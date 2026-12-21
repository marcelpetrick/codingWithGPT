import { ref } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import { useZineAnalytics } from '~/composables/use_zine_analytics'
import { retainExportAssets, useZineStore } from '~/composables/use_zine_store'
import { useZineToast } from '~/composables/use_zine_toast'
import type {
  FanzineFileErrorCode,
  FanzineImportWarning,
  HydratedZineDocument,
  UnpackedFanzine,
} from '~/types/fanzine_file'
import {
  exportErrorKey,
  exportZineToFanzineFile,
  hydrateUnpackedFanzineInBrowser,
  readFanzineFromFile,
} from '~/utils/fanzine_browser'
import { FanzineFileError } from '~/utils/fanzine_format'
import { ensureZineFontsLoaded } from '~/utils/zine_fonts'
import {
  MAX_IMAGE_EDGE_PX,
  MAX_IMAGE_PIXELS,
  MAX_SINGLE_ASSET_BYTES,
} from '../../shared/fanzine/image_limits.js'

export type FanzineExportInputMethod =
  'topbar_menu' | 'review_panel' | 'ready_dialog' | 'keyboard' | 'cloud_recovery' | 'local_recovery'
export type FanzineImportInputMethod =
  'topbar_menu' | 'empty_state' | 'drag_drop' | 'keyboard' | 'pwa_launch'

export type PreparedFanzineFile = {
  displayName: string
  previewUrl: string | null
  document: HydratedZineDocument
  assetCount: number
  cloudImportError?: string
  warnings: FanzineImportWarning[]
  inputMethod: FanzineImportInputMethod
}

export type FileDownloadResult = { error?: string; warning?: string }

type BeforeExportHook = () => Promise<() => void>

const ERROR_MESSAGE_KEYS: Record<FanzineFileErrorCode, string> = {
  FILE_TOO_LARGE: 'editor.file.errors.tooLarge',
  ARCHIVE_LIMIT_EXCEEDED: 'editor.file.errors.tooLarge',
  UNSUPPORTED_VERSION: 'editor.file.errors.unsupportedVersion',
  UNSUPPORTED_FORMAT: 'editor.file.errors.unsupportedFormat',
  MISSING_ASSET: 'editor.file.errors.invalidAsset',
  INVALID_FONT: 'editor.file.errors.invalidFont',
  INVALID_ASSET: 'editor.file.errors.invalidAsset',
  UNSAFE_PATH: 'editor.file.errors.corrupt',
  INVALID_ARCHIVE: 'editor.file.errors.corrupt',
  MISSING_MANIFEST: 'editor.file.errors.corrupt',
  INVALID_MANIFEST: 'editor.file.errors.corrupt',
  MISSING_DOCUMENT: 'editor.file.errors.corrupt',
  INVALID_DOCUMENT: 'editor.file.errors.corrupt',
}

const isExportingFile = ref(false)
let beforeExportHook: BeforeExportHook | null = null

export function registerBeforeFanzineExport(hook: BeforeExportHook | null) {
  beforeExportHook = hook
}

export function useFanzineFile() {
  const {
    state,
    documentGeneration,
    elementCount,
    hasPendingImages,
    hasPendingFont,
    captureSnapshot,
    loadDocument,
    revokeSnapshotObjectUrls,
  } = useZineStore()
  const isImportingFile = ref(false)
  const { t, locale } = useI18n()
  const toast = useZineToast()
  const { trackZineEvent, trackZineException } = useZineAnalytics()

  function showImportError(error: unknown, inputMethod: FanzineImportInputMethod) {
    const code: FanzineFileErrorCode =
      error instanceof FanzineFileError ? error.code : 'INVALID_ARCHIVE'

    trackZineEvent('zine_file_import_failed', {
      error_code: code,
      input_method: inputMethod,
      element_count: elementCount.value,
    })
    if (!(error instanceof FanzineFileError)) {
      trackZineException(error, { error_source: 'fanzine_file_import', input_method: inputMethod })
    }
    toast.add({
      color: 'error',
      title: t('editor.file.errors.importTitle'),
      description: t(ERROR_MESSAGE_KEYS[code]),
    })
  }

  function cloudImportError(archive: UnpackedFanzine, document: HydratedZineDocument) {
    if (archive.fonts.length) return t('editor.file.errors.fontsLocalOnly')
    for (const asset of archive.assets.values()) {
      if (asset.bytes.byteLength > MAX_SINGLE_ASSET_BYTES) {
        return t('editor.file.imageTooLarge', { size: MAX_SINGLE_ASSET_BYTES / 1024 ** 2 })
      }
    }
    // Use the decoded dimensions, not the metadata supplied in the archive.
    for (const element of Object.values(document.elements)) {
      const image = element.type === 'image' ? element : 'fillImage' in element && element.fillImage
      if (!image) continue
      const { naturalWidth: width, naturalHeight: height } = image
      if (Math.max(width, height) > MAX_IMAGE_EDGE_PX || width * height > MAX_IMAGE_PIXELS) {
        return t('editor.file.imageDimensions', {
          edge: MAX_IMAGE_EDGE_PX,
          megapixels: MAX_IMAGE_PIXELS / 1_000_000,
        })
      }
    }
  }

  async function prepareFanzineFile(
    file: File,
    inputMethod: FanzineImportInputMethod
  ): Promise<PreparedFanzineFile | undefined> {
    if (isImportingFile.value) return
    isImportingFile.value = true
    const generation = documentGeneration.value
    try {
      const unpacked = await readFanzineFromFile(file)
      if (generation !== documentGeneration.value) return
      const document = await hydrateUnpackedFanzineInBrowser(unpacked)
      if (generation !== documentGeneration.value) {
        revokeSnapshotObjectUrls(document)
        return
      }
      const preview = unpacked.preview
      return {
        displayName: document.documentMeta.title.trim() || file.name,
        previewUrl: preview
          ? URL.createObjectURL(new Blob([preview.bytes], { type: preview.mimeType }))
          : null,
        document,
        inputMethod,
        assetCount: unpacked.assets.size,
        cloudImportError: cloudImportError(unpacked, document),
        warnings: unpacked.warnings,
      }
    } catch (error) {
      if (generation === documentGeneration.value) showImportError(error, inputMethod)
    } finally {
      isImportingFile.value = false
    }
  }

  function discardPreparedFile(file: PreparedFanzineFile) {
    if (file.previewUrl) URL.revokeObjectURL(file.previewUrl)
    revokeSnapshotObjectUrls(file.document)
  }

  function openPreparedFile(
    file: PreparedFanzineFile,
    hadExistingContent: boolean,
    attachCloudCopy?: () => void
  ) {
    const { document, inputMethod, displayName, assetCount, warnings } = file
    if (file.previewUrl) URL.revokeObjectURL(file.previewUrl)
    loadDocument(document)
    attachCloudCopy?.()
    void ensureZineFontsLoaded(Object.values(state.value.elements))

    trackZineEvent('zine_file_imported', {
      input_method: inputMethod,
      element_count: elementCount.value,
      asset_count: assetCount,
      warning_count: warnings.length,
      had_existing_content: hadExistingContent,
    })
    toast.add(
      attachCloudCopy
        ? { title: t('zines.toast.savedNew') }
        : {
            title: t('editor.file.importSuccess', { name: displayName }),
            description: t('editor.file.importSuccessDescription'),
          }
    )
    if (!warnings.length) return
    const hasUnknownFont = warnings.some((warning) => warning.code === 'UNKNOWN_FONT')
    toast.add({
      color: 'warning',
      title: t('editor.file.warnings.title'),
      description: t(
        hasUnknownFont ? 'editor.file.warnings.unknownFont' : 'editor.file.warnings.generic'
      ),
    })
  }

  async function exportFanzine(
    inputMethod: FanzineExportInputMethod,
    options: { beforeDiscard?: boolean; pendingTitle?: string } = {}
  ): Promise<FileDownloadResult> {
    if (isExportingFile.value) return { error: t('editor.file.errors.exportFailed') }
    if (hasPendingImages.value || hasPendingFont.value) {
      const message = t(
        hasPendingFont.value ? 'editor.file.errors.fontLoading' : 'editor.file.errors.imagesLoading'
      )
      if (!options.beforeDiscard) toast.add({ color: 'warning', title: message })
      return { error: message }
    }
    isExportingFile.value = true
    const startedAt = performance.now()
    let releaseAssets: (() => void) | undefined

    try {
      const onStarted = await beforeExportHook?.()
      const snapshot = { ...state.value, ...captureSnapshot() }
      if (options.pendingTitle !== undefined) snapshot.documentMeta.title = options.pendingTitle
      releaseAssets = retainExportAssets(snapshot)
      const result = await exportZineToFanzineFile(snapshot, {
        locale: locale.value,
      })

      onStarted?.()
      trackZineEvent('zine_file_exported', {
        input_method: inputMethod,
        element_count: result.elementCount,
        asset_count: result.assetCount,
        bytes: result.bytes,
        has_preview: result.hasPreview,
        duration_ms: Math.round(performance.now() - startedAt),
      })

      const warning = result.failedCoverFont
        ? t('editor.export.noCover', { font: result.failedCoverFont })
        : undefined
      if (!options.beforeDiscard) {
        toast.add({
          title: t('editor.file.exportSuccess'),
          color: warning ? 'warning' : 'neutral',
          description:
            warning ?? t('editor.file.exportSuccessDescription', { filename: result.filename }),
        })
      }
      return { warning }
    } catch (error) {
      trackZineEvent('zine_file_export_failed', {
        input_method: inputMethod,
        element_count: elementCount.value,
        duration_ms: Math.round(performance.now() - startedAt),
      })
      trackZineException(error, { error_source: 'fanzine_file_export', input_method: inputMethod })
      const key = exportErrorKey(error)
      const description = t(
        key === 'editor.file.errors.originalUnavailable' &&
          inputMethod === 'cloud_recovery' &&
          !navigator.onLine
          ? 'zines.recovery.missingOriginals'
          : key
      )
      if (!options.beforeDiscard) {
        toast.add({
          color: 'error',
          title: t('editor.file.errors.exportTitle'),
          description,
        })
      }
      return { error: description }
    } finally {
      releaseAssets?.()
      isExportingFile.value = false
    }
  }

  return {
    isExportingFile,
    isImportingFile,
    exportFanzine,
    prepareFanzineFile,
    openPreparedFile,
    discardPreparedFile,
  }
}
