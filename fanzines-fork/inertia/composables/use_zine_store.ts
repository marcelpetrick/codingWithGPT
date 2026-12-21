import { computed, markRaw, ref, shallowReactive, type ComputedRef, type InjectionKey } from 'vue'
import {
  DEFAULT_PAGE_STYLE,
  NO_PAINT,
  PAGE_IDS,
  TEXT_COLOR_OPTIONS,
  getElementImageSrc,
  isFillableShapeElement,
  type ImageBatchInsertResult,
  type ImageElement,
  type PageId,
  type PageStyle,
  type ShapeImageFill,
  type ShapeKind,
  type TextElement,
  type ZineDocumentMeta,
  type ZineElement,
  type ZineElementDraft,
  type ZineSnapshot,
  type ZineState,
} from '../types/zine.js'
import type { HydratedZineDocument, LoadedFont } from '../types/fanzine_file.js'
import { decodeHeic, isHeicFile } from '../utils/heic.js'
import { checkFontArchiveSize } from '../utils/fanzine_browser.js'
import { FanzineFileError } from '../utils/fanzine_format.js'
import { fitTextHeight } from '../utils/fit_text_height.js'
import { DEFAULT_TEXT_FONT, ensureFontLoaded } from '../utils/zine_fonts.js'
import { isDarkBackgroundColor, isDefaultPageStyle } from '../utils/page_background.js'
import {
  clearCachedHtmlImages,
  forgetCachedHtmlImage,
  rewriteCachedImageUrls,
} from '../utils/zine_image_cache.js'
import { rewriteElementsImageSrcs } from '../utils/cloud_asset_urls.js'
import {
  MAX_IMAGE_LONG_EDGE,
  PAGE_H,
  PAGE_W,
  getPageElements,
  mapPages,
} from '../utils/zine_layout.js'
import { DEFAULT_STROKE_WIDTH, createShapeDraft, hasPaint } from '../utils/zine_shapes.js'

const MAX_WARN_SIZE = 8 * 1024 * 1024

type EditorDraft = ComputedRef<{
  revision: number
  title?: string
  text?: Pick<TextElement, 'id' | 'text'>
}>

export const editorDraftKey: InjectionKey<EditorDraft> = Symbol('editorDraft')

export type ShapeImageFillResult =
  | { ok: true; largeFile: boolean }
  | { ok: false; reason: 'browser-only' | 'not-image' | 'load-error' | 'not-found' | 'superseded' }

const cloneElement = (element: ZineElement): ZineElement =>
  isFillableShapeElement(element) && element.fillImage
    ? { ...element, fillImage: { ...element.fillImage } }
    : { ...element }

const createId = () =>
  globalThis.crypto?.randomUUID?.() ?? `zine-${Date.now()}-${Math.random().toString(16).slice(2)}`

const instantiateElementDraft = (draft: ZineElementDraft, pageId: PageId): ZineElement =>
  cloneElement({ ...draft, id: createId(), pageId } as ZineElement)

const cloneElements = (elements: Record<string, ZineElement>): Record<string, ZineElement> =>
  Object.fromEntries(
    Object.entries(elements).map(([id, element]) => [id, cloneElement(element)])
  ) as Record<string, ZineElement>

const clonePageElementIds = (pageElementIds: Record<PageId, string[]>) =>
  mapPages((pageId) => [...(pageElementIds[pageId] ?? [])])

const clonePageStyles = (pageStyles: Record<PageId, PageStyle>) =>
  mapPages((pageId) => ({ ...(pageStyles[pageId] ?? DEFAULT_PAGE_STYLE) }))

const cloneDocumentMeta = (meta?: ZineDocumentMeta): ZineDocumentMeta => ({
  title: meta?.title ?? '',
  createdAt: meta?.createdAt ?? null,
})

function collectImageSrcs(elements: Record<string, ZineElement>): Set<string> {
  const srcs = new Set<string>()
  for (const element of Object.values(elements)) {
    const src = getElementImageSrc(element)
    if (src) srcs.add(src)
  }
  return srcs
}

const createInitialZineState = (): ZineState => ({
  selectedPageId: 'front-cover',
  selectedElementId: null,
  elements: {},
  pageElementIds: mapPages(() => []),
  pageStyles: mapPages(() => ({ ...DEFAULT_PAGE_STYLE })),
  previewGuides: true,
  exportGuides: true,
  exportSafeMargins: true,
  documentMeta: cloneDocumentMeta(),
})

// Font loading can grow a box without a creator edit. Keep its original
// height for preview comparisons only, never in the saved document.
const fittedText = new Map<string, { initial: number; fitted: number }>()
export function beforeTextFit(element: ZineElement) {
  const fit = fittedText.get(element.id)
  if (!fit || element.height !== fit.fitted) return element
  return { ...element, height: fit.initial }
}

const zineState = ref<ZineState>(createInitialZineState())
const documentGeneration = ref(0)
const pendingImages = shallowReactive(new Set<Promise<unknown>>())
const hasPendingFont = ref(false)
const hasPendingImages = computed(() => pendingImages.size > 0)
const shapeFills = new Map<string, Promise<unknown>>()
const sessionResetCallbacks = new Set<() => void>()
const imageSrcRewriteCallbacks = new Set<(transform: (src: string) => string) => void>()

export function registerZineSessionReset(callback: () => void) {
  sessionResetCallbacks.add(callback)
}

export function registerImageSrcRewrite(callback: (transform: (src: string) => string) => void) {
  imageSrcRewriteCallbacks.add(callback)
  return () => {
    imageSrcRewriteCallbacks.delete(callback)
  }
}

// A deleted image can still be needed by a toolbar undo or redo. Defer only
// requested revocations until all retained snapshots release their URLs.
const retainedUrls = new Map<string, { count: number; pending: boolean }>()

export function retainSnapshotObjectUrls(snapshot: ZineSnapshot) {
  const urls = [...collectImageSrcs(snapshot.elements)].filter((src) => src.startsWith('blob:'))
  for (const src of urls) {
    const entry = retainedUrls.get(src) ?? { count: 0, pending: false }
    entry.count++
    retainedUrls.set(src, entry)
  }

  return () => {
    for (const src of urls) {
      const entry = retainedUrls.get(src)
      if (!entry || --entry.count > 0) continue
      retainedUrls.delete(src)
      if (entry.pending) revokeObjectUrl(src)
    }
  }
}

// A document and a pending download can share the same verified bytes.
// Register one browser face per digest until the last consumer lets go.
const registeredFonts = new Map<string, { face: FontFace; users: number }>()

export function retainFonts(fonts: ZineSnapshot['fonts']) {
  for (const font of fonts ?? []) {
    const entry = registeredFonts.get(font.ref) ?? { face: font.face, users: 0 }
    font.face = entry.face
    document.fonts.add(entry.face)
    entry.users++
    registeredFonts.set(font.ref, entry)
  }
  return () => releaseFonts(fonts)
}

function releaseFonts(fonts: ZineSnapshot['fonts']) {
  for (const { ref: family } of fonts ?? []) {
    const entry = registeredFonts.get(family)
    if (!entry || --entry.users > 0) continue
    document.fonts.delete(entry.face)
    registeredFonts.delete(family)
  }
}

export function restoreDocumentFonts() {
  for (const { face } of zineState.value.fonts ?? []) document.fonts.add(face)
}

export function retainExportAssets(snapshot: ZineSnapshot) {
  const releaseFaces = retainFonts(snapshot.fonts)
  const releaseImages = retainSnapshotObjectUrls(snapshot)
  return () => {
    releaseImages()
    releaseFaces()
  }
}

function revokeObjectUrl(src?: string | null) {
  if (typeof window === 'undefined' || !src?.startsWith('blob:')) return
  const retained = retainedUrls.get(src)
  if (retained) {
    retained.pending = true
    return
  }
  URL.revokeObjectURL(src)
}

const revokeIfObjectUrl = (element?: ZineElement) => revokeObjectUrl(getElementImageSrc(element))
const hasPositiveDimensions = (w: number, h: number) =>
  Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0
const isImageFile = (file: File) => file.type.startsWith('image/') || isHeicFile(file)
const isEmptyTextElement = (element: ZineElement | undefined): element is TextElement =>
  element?.type === 'text' && element.text.trim().length === 0

function loadImageFromObjectUrl(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () =>
      hasPositiveDimensions(image.naturalWidth, image.naturalHeight)
        ? resolve(image)
        : reject(new Error('The image has invalid dimensions.'))
    image.onerror = () => reject(new Error('The image could not be loaded.'))
    image.src = src
  })
}

async function loadLocalImage(blob: Blob) {
  const src = URL.createObjectURL(blob)
  try {
    return { src, image: await loadImageFromObjectUrl(src) }
  } catch (error) {
    URL.revokeObjectURL(src)
    throw error
  }
}

// Decoding finishes before the element is inserted. Keep the whole edit
// pending until every selected image has been applied to the canvas.
function trackImageEdit<T>(edit: Promise<T>) {
  pendingImages.add(edit)
  return edit.finally(() => pendingImages.delete(edit))
}

async function readImageFile(file: File) {
  const heic = isHeicFile(file)
  const original = await loadLocalImage(file).catch((error) => {
    if (!heic) throw error
    return null
  })
  const image = original?.image ?? (await decodeHeic(file))
  let canvas: HTMLCanvasElement | null = null
  try {
    const width = 'naturalWidth' in image ? image.naturalWidth : image.width
    const height = 'naturalHeight' in image ? image.naturalHeight : image.height
    if (!hasPositiveDimensions(width, height)) throw new Error('The image has invalid dimensions.')

    const scale = Math.min(1, MAX_IMAGE_LONG_EDGE / Math.max(width, height))
    if (original && !heic && scale === 1) {
      // The selected file may move or the picker's permission may expire before export.
      const copy = new Blob([await file.arrayBuffer()], { type: file.type })
      return { src: URL.createObjectURL(copy), image: original.image }
    }

    canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Could not prepare image')

    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const jpeg = heic || file.type === 'image/jpeg'
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas!.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('The image could not be downsampled.'))),
        jpeg ? 'image/jpeg' : 'image/png',
        jpeg ? 0.9 : undefined
      )
    })
    return await loadLocalImage(blob)
  } finally {
    if (original) URL.revokeObjectURL(original.src)
    if ('close' in image && typeof image.close === 'function') image.close()
    if (canvas) canvas.width = canvas.height = 0
  }
}

export function useZineStore() {
  const state = zineState

  const selectedElement = computed(() => {
    const id = state.value.selectedElementId
    return id ? (state.value.elements[id] ?? null) : null
  })
  const currentPageElements = computed(() =>
    getPageElements(state.value, state.value.selectedPageId)
  )
  const currentPageStyle = computed(() => state.value.pageStyles[state.value.selectedPageId])
  const elementCount = computed(() => Object.keys(state.value.elements).length)
  const hasContent = computed(
    () =>
      elementCount.value > 0 ||
      PAGE_IDS.some((pageId) => !isDefaultPageStyle(state.value.pageStyles[pageId]))
  )
  const hasDraft = computed(
    () =>
      hasContent.value ||
      Boolean(state.value.documentMeta?.title) ||
      !state.value.exportGuides ||
      !state.value.exportSafeMargins
  )

  // A loaded document has a creation date even after its last page is cleared.
  // Keep the project and its Undo history protected until the creator leaves.
  const hasProject = computed(() => hasDraft.value || Boolean(state.value.documentMeta?.createdAt))

  function pageHasContent(pageId: PageId) {
    if (!isDefaultPageStyle(state.value.pageStyles[pageId])) return true
    return state.value.pageElementIds[pageId].some((id) => {
      const element = state.value.elements[id]
      return element && !isEmptyTextElement(element)
    })
  }

  function deleteSelectedEmptyTextElement() {
    const selectedId = state.value.selectedElementId
    if (selectedId && isEmptyTextElement(state.value.elements[selectedId])) {
      deleteElement(selectedId)
    }
  }

  function selectPage(pageId: PageId) {
    deleteSelectedEmptyTextElement()
    state.value.selectedPageId = pageId
    state.value.selectedElementId = null
  }

  function selectElement(id: string | null) {
    if (id !== state.value.selectedElementId) deleteSelectedEmptyTextElement()
    state.value.selectedElementId = id
  }

  function insertElement(element: ZineElement) {
    deleteSelectedEmptyTextElement()
    state.value.elements[element.id] = element
    state.value.pageElementIds[element.pageId].push(element.id)
    state.value.selectedElementId = element.id
  }

  async function addImageElement(
    file: File,
    pageId: PageId = state.value.selectedPageId
  ): Promise<boolean> {
    if (typeof window === 'undefined' || !isImageFile(file)) return false

    try {
      const target = state.value.elements
      const { src, image } = await readImageFile(file)
      if (target !== state.value.elements) {
        revokeObjectUrl(src)
        return false
      }
      const margin = PAGE_W * 0.1
      const scale = Math.min(
        (PAGE_W - margin * 2) / image.naturalWidth,
        (PAGE_H - margin * 2) / image.naturalHeight,
        1
      )
      const width = image.naturalWidth * scale
      const height = image.naturalHeight * scale

      insertElement({
        id: createId(),
        type: 'image',
        pageId,
        src,
        fileName: file.name,
        naturalWidth: image.naturalWidth,
        naturalHeight: image.naturalHeight,
        x: (PAGE_W - width) / 2,
        y: (PAGE_H - height) / 2,
        width,
        height,
        rotation: 0,
        opacity: 1,
      } satisfies ImageElement)
      return true
    } catch {
      return false
    }
  }

  async function addImageElements(
    files: File[],
    startPageId?: PageId
  ): Promise<ImageBatchInsertResult> {
    const result: ImageBatchInsertResult = {
      importedCount: 0,
      skippedFiles: [],
      largeFileCount: 0,
      overflowCount: 0,
    }
    const effectiveStart =
      startPageId && PAGE_IDS.includes(startPageId) ? startPageId : state.value.selectedPageId
    const targetPageIds = PAGE_IDS.slice(Math.max(PAGE_IDS.indexOf(effectiveStart), 0))
    let targetPageIndex = 0
    let lastInsertedPageId: PageId | null = null
    const target = state.value.elements

    for (const file of files) {
      const pageId = targetPageIds[targetPageIndex]
      if (!pageId) {
        result.overflowCount += 1
        result.skippedFiles.push({ fileName: file.name, reason: 'no-page' })
        continue
      }

      const inserted = await addImageElement(file, pageId)
      if (target !== state.value.elements) return result

      if (!inserted) {
        result.skippedFiles.push({
          fileName: file.name,
          reason:
            typeof window === 'undefined'
              ? 'browser-only'
              : isImageFile(file)
                ? 'load-error'
                : 'not-image',
        })
        continue
      }

      result.importedCount += 1
      targetPageIndex += 1
      lastInsertedPageId = pageId
      if (file.size > MAX_WARN_SIZE) result.largeFileCount += 1
    }

    if (lastInsertedPageId) state.value.selectedPageId = lastInsertedPageId
    return result
  }

  const defaultInkForPage = (pageId: PageId) =>
    isDarkBackgroundColor(state.value.pageStyles[pageId].backgroundColor)
      ? TEXT_COLOR_OPTIONS[1]
      : TEXT_COLOR_OPTIONS[0]

  function addTextElement(text: string) {
    const pageId = state.value.selectedPageId
    const element: TextElement = {
      id: createId(),
      type: 'text',
      pageId,
      text,
      x: PAGE_W * 0.15,
      y: PAGE_H * 0.16,
      width: PAGE_W * 0.7,
      height: 180,
      rotation: 0,
      opacity: 1,
      fontFamily: DEFAULT_TEXT_FONT,
      fontSize: 64,
      fontStyle: 'normal',
      fill: defaultInkForPage(pageId),
      align: 'left',
      lineHeight: 1.2,
    }
    insertElement(element)
    return element.id
  }

  function addShapeElement(kind: ShapeKind) {
    const pageId = state.value.selectedPageId
    const element = {
      ...createShapeDraft(kind, defaultInkForPage(pageId)),
      id: createId(),
      pageId,
    } as ZineElement
    insertElement(element)
    return element.id
  }

  function addElementDrafts(pageId: PageId, drafts: ZineElementDraft[]) {
    deleteSelectedEmptyTextElement()
    const ids = drafts.map((draft) => {
      const element = instantiateElementDraft(draft, pageId)
      state.value.elements[element.id] = element
      state.value.pageElementIds[pageId].push(element.id)
      return element.id
    })
    state.value.selectedPageId = pageId
    state.value.selectedElementId = null
    return ids
  }

  function releaseUnusedImageSrc(src: string | null, excludeId?: string) {
    if (!src) return
    const stillUsed = Object.values(state.value.elements).some(
      (element) => element.id !== excludeId && getElementImageSrc(element) === src
    )
    if (stillUsed) return
    forgetCachedHtmlImage(src)
    revokeObjectUrl(src)
  }

  async function setShapeImageFill(id: string, file: File): Promise<ShapeImageFillResult> {
    if (typeof window === 'undefined') return { ok: false, reason: 'browser-only' }
    if (!isImageFile(file)) return { ok: false, reason: 'not-image' }

    const existing = state.value.elements[id]
    if (!existing || !isFillableShapeElement(existing)) return { ok: false, reason: 'not-found' }

    // A reopened file can reuse the shape ID. Only this exact read may fill it.
    const reading = readImageFile(file)
    shapeFills.set(id, reading)
    try {
      const { src, image } = await reading
      if (shapeFills.get(id) !== reading) {
        revokeObjectUrl(src)
        return { ok: false, reason: 'superseded' }
      }

      const current = state.value.elements[id]
      if (!current || !isFillableShapeElement(current)) {
        revokeObjectUrl(src)
        return { ok: false, reason: 'not-found' }
      }

      const previousSrc = current.fillImage?.src ?? null
      state.value.elements[id] = {
        ...current,
        fill: NO_PAINT,
        fillImage: {
          src,
          fileName: file.name,
          naturalWidth: image.naturalWidth,
          naturalHeight: image.naturalHeight,
          filter: current.fillImage?.filter,
          risographColor: current.fillImage?.risographColor,
        },
      }
      if (state.value.selectedPageId === current.pageId) selectElement(id)
      if (previousSrc && previousSrc !== src) releaseUnusedImageSrc(previousSrc, id)
      return { ok: true, largeFile: file.size > MAX_WARN_SIZE }
    } catch {
      return {
        ok: false,
        reason: shapeFills.get(id) !== reading ? 'superseded' : 'load-error',
      }
    } finally {
      if (shapeFills.get(id) === reading) shapeFills.delete(id)
    }
  }

  function setShapeColorFill(id: string, fill: string) {
    const current = state.value.elements[id]
    if (!current || !isFillableShapeElement(current)) return
    shapeFills.delete(id)
    const previousSrc = current.fillImage?.src ?? null
    state.value.elements[id] = { ...current, fill, fillImage: undefined }
    releaseUnusedImageSrc(previousSrc, id)
  }

  function clearShapeImageFill(id: string) {
    const current = state.value.elements[id]
    if (!current || !isFillableShapeElement(current) || !current.fillImage) return
    shapeFills.delete(id)
    const previousSrc = current.fillImage.src
    const restoreBorder = !hasPaint(current.stroke)
    state.value.elements[id] = {
      ...current,
      fill: NO_PAINT,
      fillImage: undefined,
      stroke: restoreBorder ? defaultInkForPage(current.pageId) : current.stroke,
      strokeWidth:
        restoreBorder && current.strokeWidth <= 0 ? DEFAULT_STROKE_WIDTH : current.strokeWidth,
    }
    releaseUnusedImageSrc(previousSrc, id)
  }

  function updateShapeFillImage(
    id: string,
    patch: Partial<Pick<ShapeImageFill, 'filter' | 'risographColor'>>
  ) {
    const current = state.value.elements[id]
    if (!current || !isFillableShapeElement(current) || !current.fillImage) return
    state.value.elements[id] = { ...current, fillImage: { ...current.fillImage, ...patch } }
  }

  // Imported faces stay available throughout the project. Library selections
  // belong to the text that uses them and to its undo snapshots.
  function releaseUnusedLibraryFont(previous: ZineElement) {
    const fonts = state.value.fonts
    if (!fonts || previous.type !== 'text') return
    const font = fonts.find((item) => item.fromLibrary && item.ref === previous.fontFamily)
    if (!font) return
    const used = Object.values(state.value.elements).some(
      (element) => element.type === 'text' && element.fontFamily === font.ref
    )
    if (used) return
    setFonts(markRaw(fonts.filter((item) => item !== font)))
  }

  function updateElement(id: string, patch: Partial<ZineElement>) {
    const current = state.value.elements[id]
    if (!current) return
    state.value.elements[id] = { ...current, ...patch } as ZineElement
    if ('fontFamily' in patch) releaseUnusedLibraryFont(current)
  }

  function growTextBox(element: TextElement, height: number) {
    if (height <= element.height) return
    fittedText.set(element.id, { initial: beforeTextFit(element).height, fitted: height })
    updateElement(element.id, { height })
  }

  function rewriteImageSrcs(transform: (src: string) => string) {
    const replacedSrcs = rewriteElementsImageSrcs(state.value.elements, transform)
    rewriteCachedImageUrls(transform)
    for (const oldSrc of replacedSrcs) {
      if (!Object.values(state.value.elements).some((el) => getElementImageSrc(el) === oldSrc)) {
        forgetCachedHtmlImage(oldSrc)
      }
    }
    for (const callback of imageSrcRewriteCallbacks) callback(transform)
  }

  function deleteElement(id: string) {
    const current = state.value.elements[id]
    if (!current) return
    shapeFills.delete(id)
    const imageSrc = getElementImageSrc(current)
    delete state.value.elements[id]
    releaseUnusedLibraryFont(current)
    state.value.pageElementIds[current.pageId] = state.value.pageElementIds[current.pageId].filter(
      (item) => item !== id
    )
    releaseUnusedImageSrc(imageSrc)
    if (state.value.selectedElementId === id) state.value.selectedElementId = null
  }

  const deleteElements = (ids: string[]) => ids.forEach(deleteElement)

  function reorderElement(id: string, delta: 1 | -1) {
    const element = state.value.elements[id]
    if (!element) return
    const ids = state.value.pageElementIds[element.pageId]
    const index = ids.indexOf(id)
    const next = index + delta
    if (index === -1 || next < 0 || next >= ids.length) return
    ids.splice(index, 1)
    ids.splice(next, 0, id)
  }

  const moveElementForward = (id: string) => reorderElement(id, 1)
  const moveElementBackward = (id: string) => reorderElement(id, -1)

  function setPageStyle(pageId: PageId, patch: Partial<PageStyle>) {
    state.value.pageStyles[pageId] = { ...state.value.pageStyles[pageId], ...patch }
  }

  function applyPageStyleToAll(style: PageStyle) {
    for (const pageId of PAGE_IDS) state.value.pageStyles[pageId] = { ...style }
  }

  const captureSnapshot = (): ZineSnapshot => ({
    fonts: state.value.fonts,
    elements: cloneElements(state.value.elements),
    pageElementIds: clonePageElementIds(state.value.pageElementIds),
    pageStyles: clonePageStyles(state.value.pageStyles),
    selectedPageId: state.value.selectedPageId,
    exportGuides: state.value.exportGuides,
    exportSafeMargins: state.value.exportSafeMargins,
    documentMeta: cloneDocumentMeta(state.value.documentMeta),
  })

  function setFonts(fonts?: ZineState['fonts']) {
    if (fonts === state.value.fonts) return
    const previous = state.value.fonts
    retainFonts(fonts)
    state.value.fonts = fonts
    releaseFonts(previous)
  }

  async function applyCustomFont(
    font: LoadedFont,
    signal: AbortSignal,
    locale: string,
    draft: EditorDraft
  ) {
    const id = selectedElement.value?.id
    if (!id || signal.aborted) return
    // Keep a candidate registered during the browser check, outside the document
    // and its undo history until the exact face is ready for layout.
    retainFonts([font])
    try {
      const patch = { fontFamily: font.ref, fontStyle: 'normal' } as const
      while (!signal.aborted) {
        const element: ZineElement | null = selectedElement.value
        if (element?.type !== 'text' || element.id !== id) return
        const edit = draft.value
        const text = edit.text?.id === id ? edit.text : undefined
        await ensureFontLoaded(font.ref, 'normal', {
          fonts: [font],
          text: text?.text ?? element.text,
        })
        if (signal.aborted) return
        if (draft.value !== edit) continue

        const snapshot = captureSnapshot()
        const current = snapshot.fonts ?? []
        const fonts = current.some((entry) => entry.ref === font.ref)
          ? current
          : markRaw([...current, font])
        // The canvas grows the stored text first. An inline draft can then
        // require even more space when the creator finishes editing.
        const candidate = { ...element, ...patch }
        const height = Math.max(element.height, fitTextHeight(candidate))
        const preview = { ...candidate, height }
        if (text) {
          preview.text = text.text
          preview.height = Math.max(height, fitTextHeight(preview))
        }
        snapshot.elements[id] = preview
        if (edit.title !== undefined) snapshot.documentMeta.title = edit.title
        // The creator can keep typing while the browser reads images or renders
        // the cover. Neither a pass nor a failure applies to a newer revision.
        try {
          await checkFontArchiveSize({ ...state.value, ...snapshot, fonts }, signal, locale)
        } catch (error) {
          if (error instanceof FanzineFileError && draft.value !== edit) continue
          throw error
        }
        if (signal.aborted || selectedElement.value?.id !== id) return
        if (draft.value !== edit) continue
        setFonts(fonts)
        updateElement(id, { ...patch, height })
        return
      }
    } finally {
      releaseFonts([font])
    }
  }

  function leaveDocument() {
    setFonts()
    fittedText.clear()
    documentGeneration.value += 1
    pendingImages.clear()
    shapeFills.clear()
    Object.values(state.value.elements).forEach(revokeIfObjectUrl)
    clearCachedHtmlImages()
  }

  function revokeUnkeptImages(sourceElements: Record<string, ZineElement>, keptSrcs: Set<string>) {
    for (const element of Object.values(sourceElements)) {
      const src = getElementImageSrc(element)
      if (!src || keptSrcs.has(src)) continue
      forgetCachedHtmlImage(src)
      revokeObjectUrl(src)
    }
  }

  function loadDocument(document: HydratedZineDocument) {
    leaveDocument()
    setFonts(document.fonts)
    Object.assign(state.value, {
      previewGuides: true,
      elements: cloneElements(document.elements),
      pageElementIds: clonePageElementIds(document.pageElementIds),
      pageStyles: clonePageStyles(document.pageStyles),
      exportGuides: document.exportGuides,
      exportSafeMargins: document.exportSafeMargins,
      documentMeta: cloneDocumentMeta(document.documentMeta),
      selectedPageId: 'front-cover' as PageId,
      selectedElementId: null,
    })
  }

  function replaceZine(
    pages: Partial<Record<PageId, ZineElementDraft[]>>,
    pageStyles?: Partial<Record<PageId, PageStyle>>
  ): string[] {
    const nextElements: Record<string, ZineElement> = {}
    const createdIds: string[] = []
    const nextPageElementIds = mapPages((pageId) =>
      (pages[pageId] ?? []).map((draft) => {
        const element = instantiateElementDraft(draft, pageId)
        nextElements[element.id] = element
        createdIds.push(element.id)
        return element.id
      })
    )
    const nextPageStyles = mapPages((pageId) => ({
      ...(pageStyles?.[pageId] ?? DEFAULT_PAGE_STYLE),
    }))

    leaveDocument()
    Object.assign(state.value, {
      previewGuides: true,
      exportGuides: true,
      exportSafeMargins: true,
      elements: nextElements,
      pageElementIds: nextPageElementIds,
      pageStyles: nextPageStyles,
      documentMeta: cloneDocumentMeta(),
      selectedPageId: 'front-cover' as PageId,
      selectedElementId: null,
    })
    return createdIds
  }

  function restoreSnapshot(snapshot: ZineSnapshot) {
    setFonts(snapshot.fonts)
    pendingImages.clear()
    shapeFills.clear()
    const keptSrcs = collectImageSrcs(snapshot.elements)
    for (const src of keptSrcs) {
      const retained = retainedUrls.get(src)
      if (retained) retained.pending = false
    }
    revokeUnkeptImages(state.value.elements, keptSrcs)

    Object.assign(state.value, {
      elements: cloneElements(snapshot.elements),
      pageElementIds: clonePageElementIds(snapshot.pageElementIds),
      pageStyles: clonePageStyles(snapshot.pageStyles),
      selectedPageId: snapshot.selectedPageId,
      exportGuides: snapshot.exportGuides,
      exportSafeMargins: snapshot.exportSafeMargins,
      documentMeta: cloneDocumentMeta(snapshot.documentMeta),
      selectedElementId: null,
    })
  }

  // Whole-project Undo changes the save destination. Canvas Undo stays in this project.
  function restoreProject(snapshot: ZineSnapshot) {
    fittedText.clear()
    // Restore retained images before releasing the discarded draft.
    restoreSnapshot(snapshot)
    documentGeneration.value += 1
  }

  function revokeSnapshotObjectUrls(snapshot: Pick<ZineSnapshot, 'elements'>) {
    revokeUnkeptImages(snapshot.elements, collectImageSrcs(state.value.elements))
  }

  function resetZine() {
    leaveDocument()
    state.value = createInitialZineState()
  }

  function resetSession() {
    resetZine()
    for (const callback of sessionResetCallbacks) callback()
  }

  return {
    state,
    documentGeneration,
    selectedElement,
    currentPageElements,
    currentPageStyle,
    elementCount,
    hasContent,
    hasDraft,
    hasProject,
    hasPendingImages,
    hasPendingFont,
    pageHasContent,
    selectPage,
    selectElement,
    setPageStyle,
    applyPageStyleToAll,
    addImageElement: (file: File, pageId?: PageId) => trackImageEdit(addImageElement(file, pageId)),
    addImageElements: (files: File[], pageId?: PageId) =>
      trackImageEdit(addImageElements(files, pageId)),
    addTextElement,
    addShapeElement,
    setShapeImageFill: (id: string, file: File) => trackImageEdit(setShapeImageFill(id, file)),
    setShapeColorFill,
    clearShapeImageFill,
    updateShapeFillImage,
    addElementDrafts,
    updateElement,
    applyCustomFont,
    growTextBox,
    rewriteImageSrcs,
    deleteElement,
    deleteElements,
    moveElementForward,
    moveElementBackward,
    captureSnapshot,
    loadDocument,
    replaceZine,
    restoreSnapshot,
    restoreProject,
    revokeSnapshotObjectUrls,
    resetZine,
    resetSession,
  }
}
