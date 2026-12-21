import { BundledFontError } from './zine_fonts.js'
import { markRaw } from 'vue'
import { decodeFonts } from './bundled_fonts.js'
import { getElementImageSrc, type ZineState } from '../types/zine.js'
import {
  FANZINE_MIME_TYPE,
  MAX_FANZINE_ARCHIVE_BYTES,
  MAX_FANZINE_ENTRY_COUNT,
  MAX_FANZINE_JSON_BYTES,
  MAX_FANZINE_PREVIEW_BYTES,
  type FanzinePreviewData,
  type HydratedZineDocument,
  type UnpackedFanzine,
} from '../types/fanzine_file.js'
import { canvasToBytes } from './canvas_bytes.js'
import { withDeadline } from './with_deadline.js'
import { triggerBlobDownload } from './download.js'
import {
  FanzineFileError,
  assertArchiveFits,
  buildFanzineFilename,
  detectImageMime,
  hasNonDefaultJpegOrientation,
  hydrateZineDocumentToState,
  packFanzineArchive,
  serializeZineStateToDocument,
  unpackFanzineArchive,
  type HydratedAssetInfo,
} from './fanzine_format.js'
import { loadCachedHtmlImage, readZineImage } from './zine_image_cache.js'
import { MAX_IMAGE_LONG_EDGE, getPageElements } from './zine_layout.js'

const COVER_PREVIEW_WIDTH_PX = 480
const COVER_PREVIEW_WEBP_QUALITY = 0.82

function decodeDataUrl(dataUrl: string): Uint8Array<ArrayBuffer> {
  const commaIndex = dataUrl.indexOf(',')
  if (commaIndex === -1) throw new FanzineFileError('INVALID_ASSET', 'Malformed data: image URL')

  const isBase64 = dataUrl.slice(5, commaIndex).toLowerCase().includes(';base64')
  const decoded = isBase64
    ? atob(dataUrl.slice(commaIndex + 1))
    : decodeURIComponent(dataUrl.slice(commaIndex + 1))
  const bytes = new Uint8Array(decoded.length)
  for (let i = 0; i < decoded.length; i++) bytes[i] = decoded.charCodeAt(i)
  return bytes
}

async function canvasToImageBytes(
  canvas: HTMLCanvasElement,
  mimeType: 'image/png' | 'image/jpeg',
  quality?: number
): Promise<Uint8Array<ArrayBuffer>> {
  const bytes = await canvasToBytes(canvas, mimeType, quality)
  if (!bytes) {
    throw new FanzineFileError('INVALID_ASSET', 'Could not rasterize image asset')
  }
  return bytes
}

async function rasterizeImageSrc(
  src: string,
  mimeType: 'image/png' | 'image/jpeg',
  quality?: number
): Promise<Uint8Array<ArrayBuffer>> {
  const image = await loadCachedHtmlImage(src)
  const sourceWidth = image.naturalWidth || image.width
  const sourceHeight = image.naturalHeight || image.height
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    throw new FanzineFileError('INVALID_ASSET', 'Image has invalid dimensions')
  }

  const scale = Math.min(1, MAX_IMAGE_LONG_EDGE / Math.max(sourceWidth, sourceHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(sourceWidth * scale))
  canvas.height = Math.max(1, Math.round(sourceHeight * scale))

  try {
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new FanzineFileError('INVALID_ASSET', 'Could not acquire 2D context to rasterize image')
    }
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    return await canvasToImageBytes(canvas, mimeType, quality)
  } finally {
    canvas.width = canvas.height = 0
  }
}

async function fetchRawBrowserAssetBytes(
  src: string,
  signal?: AbortSignal
): Promise<Uint8Array<ArrayBuffer>> {
  if (src.startsWith('data:')) return decodeDataUrl(src)

  if (src.startsWith('blob:')) {
    const response = await fetch(src, { signal })
    if (!response.ok) throw new FanzineFileError('INVALID_ASSET', 'Could not read local image blob')
    return new Uint8Array(await response.arrayBuffer())
  }

  let resolvedUrl: URL
  try {
    resolvedUrl = new URL(src, window.location.origin)
  } catch {
    throw new FanzineFileError('INVALID_ASSET', 'Invalid image URL')
  }
  if (resolvedUrl.origin !== window.location.origin) {
    throw new FanzineFileError('INVALID_ASSET', 'External image URLs cannot be bundled')
  }

  const blob = await readZineImage(src, signal)
  if (!blob) {
    throw new FanzineFileError(
      'INVALID_ASSET',
      `Could not fetch bundled image ${resolvedUrl.pathname}`
    )
  }
  return new Uint8Array(await blob.arrayBuffer())
}

export async function resolveBrowserAssetBytes(
  src: string,
  signal?: AbortSignal
): Promise<Uint8Array<ArrayBuffer>> {
  const rawBytes = await fetchRawBrowserAssetBytes(src, signal)
  const mime = detectImageMime(rawBytes)
  if (mime === 'image/jpeg' && hasNonDefaultJpegOrientation(rawBytes)) {
    return rasterizeImageSrc(src, 'image/jpeg', 0.92)
  }
  return mime ? rawBytes : rasterizeImageSrc(src, 'image/png')
}

export async function renderCoverPreview(state: ZineState): Promise<FanzinePreviewData | null> {
  if (typeof window === 'undefined') return null

  try {
    const { renderPageCanvas } = await import('./render_page.js')
    const canvas = await renderPageCanvas(getPageElements(state, 'front-cover'), {
      width: COVER_PREVIEW_WIDTH_PX,
      pixelRatio: 1,
      fonts: state.fonts,
      pageStyle: state.pageStyles['front-cover'],
    })
    if (!canvas) return null

    try {
      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(
          (b) =>
            b && (b.type === 'image/webp' || b.type === 'image/png')
              ? resolve(b)
              : canvas.toBlob(resolve, 'image/png'),
          'image/webp',
          COVER_PREVIEW_WEBP_QUALITY
        )
      })
      if (!blob) return null

      const bytes = new Uint8Array(await blob.arrayBuffer())
      const isWebp = blob.type === 'image/webp'
      return {
        path: isWebp ? 'preview/cover.webp' : 'preview/cover.png',
        mimeType: isWebp ? 'image/webp' : 'image/png',
        bytes,
      }
    } finally {
      canvas.width = canvas.height = 0
    }
  } catch (error) {
    if (error instanceof BundledFontError) throw error
    return null
  }
}

export type ExportFanzineResult = {
  filename: string
  bytes: number
  assetCount: number
  elementCount: number
  hasPreview: boolean
  failedCoverFont?: string
}

async function prepareArchive(
  state: ZineState,
  options: { locale?: string; signal?: AbortSignal } = {}
) {
  if (typeof window === 'undefined') {
    throw new FanzineFileError('INVALID_ARCHIVE', 'Export is only available in the browser')
  }

  // The cover is optional. Preserve the editable backup even if the browser cannot draw it.
  let failedCoverFont: string | undefined
  const preview = await renderCoverPreview(state).catch((error) => {
    if (!(error instanceof BundledFontError)) throw error
    failedCoverFont = error.label
    return null
  })
  options.signal?.throwIfAborted()
  const pkg = await serializeZineStateToDocument(
    state,
    async (src) => {
      try {
        return await resolveBrowserAssetBytes(src, options.signal)
      } catch {
        options.signal?.throwIfAborted()
        throw new FanzineFileError('MISSING_ASSET', 'Could not read the original image')
      }
    },
    {
      title: state.documentMeta?.title,
      createdAt: state.documentMeta?.createdAt,
      locale: options.locale,
      preview,
    }
  )

  return { pkg, failedCoverFont }
}

export function checkFontArchiveSize(state: ZineState, signal: AbortSignal, locale: string) {
  return withDeadline(signal, 30_000, async (deadline) => {
    // A text-only design can skip painting the cover if there's room for the
    // maximum preview, both JSON files and every ZIP header. Always check the
    // actual serialized notices and text against the reader's limits.
    const fonts = state.fonts ?? []
    const fontBytes = fonts.reduce((sum, font) => sum + font.data.byteLength, 0)
    const overhead =
      2 * MAX_FANZINE_JSON_BYTES + MAX_FANZINE_PREVIEW_BYTES + 256 * MAX_FANZINE_ENTRY_COUNT
    if (
      fonts.length + 3 <= MAX_FANZINE_ENTRY_COUNT &&
      fontBytes + overhead <= MAX_FANZINE_ARCHIVE_BYTES &&
      !Object.values(state.elements).some(getElementImageSrc)
    ) {
      const pkg = await serializeZineStateToDocument(state, resolveBrowserAssetBytes, { locale })
      return assertArchiveFits(pkg)
    }

    const { pkg } = await prepareArchive(state, { locale, signal: deadline })
    await assertArchiveFits(pkg)
  })
}

async function buildArchive(
  state: ZineState,
  options: { locale?: string; signal?: AbortSignal } = {}
): Promise<Omit<ExportFanzineResult, 'bytes'> & { bytes: Uint8Array<ArrayBuffer> }> {
  const { pkg, failedCoverFont } = await prepareArchive(state, options)
  return {
    bytes: await packFanzineArchive(pkg),
    filename: buildFanzineFilename(pkg.document.metadata.title),
    assetCount: pkg.manifest.assetCount,
    elementCount: pkg.manifest.elementCount,
    hasPreview: Boolean(pkg.preview),
    failedCoverFont,
  }
}

export function exportErrorKey(error: unknown) {
  if (!(error instanceof FanzineFileError)) return 'editor.file.errors.exportFailed'
  if (error.code === 'ARCHIVE_LIMIT_EXCEEDED') return 'editor.file.errors.complexityLimit'
  if (error.code === 'FILE_TOO_LARGE') {
    return 'editor.file.errors.exportLimit'
  }
  if (error.code === 'INVALID_ASSET' || error.code === 'MISSING_ASSET') {
    return 'editor.file.errors.originalUnavailable'
  }
  return 'editor.file.errors.cannotReopen'
}

export async function validateEditableArchive(bytes: Uint8Array, signal?: AbortSignal) {
  const unpacked = await unpackFanzineArchive(bytes)
  await decodeFonts(unpacked.fonts)
  // A valid header and hash do not guarantee that the browser can decode the image.
  // Check one at a time without retaining a second set of images alongside the canvas.
  for (const asset of unpacked.assets.values()) {
    signal?.throwIfAborted()
    const url = URL.createObjectURL(new Blob([asset.bytes], { type: asset.mimeType }))
    try {
      await verifyDecodableImage(url)
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

export async function packZineStateToBytes(
  state: ZineState,
  options: { locale?: string; signal?: AbortSignal } = {}
) {
  return withDeadline(options.signal, 30_000, async (signal) => {
    const packed = await buildArchive(state, { locale: options.locale, signal })
    signal.throwIfAborted()
    await validateEditableArchive(packed.bytes, signal)
    return packed
  })
}

export async function exportZineToFanzineFile(
  state: ZineState,
  options: { locale?: string; filename?: string } = {}
): Promise<ExportFanzineResult> {
  const packed = await packZineStateToBytes(state, options)
  const filename = options.filename ?? packed.filename
  triggerBlobDownload(new Blob([packed.bytes], { type: FANZINE_MIME_TYPE }), filename)
  return {
    filename,
    bytes: packed.bytes.byteLength,
    assetCount: packed.assetCount,
    elementCount: packed.elementCount,
    hasPreview: packed.hasPreview,
    failedCoverFont: packed.failedCoverFont,
  }
}

export async function readFanzineFromFile(file: File): Promise<UnpackedFanzine> {
  if (file.size > MAX_FANZINE_ARCHIVE_BYTES) {
    throw new FanzineFileError('FILE_TOO_LARGE', 'The selected .fanzine file is too large')
  }
  return unpackFanzineArchive(new Uint8Array(await file.arrayBuffer()))
}

function verifyDecodableImage(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () =>
      image.naturalWidth > 0 && image.naturalHeight > 0
        ? resolve({ width: image.naturalWidth, height: image.naturalHeight })
        : reject(new FanzineFileError('INVALID_ASSET', 'Decoded image has invalid dimensions'))
    image.onerror = () =>
      reject(new FanzineFileError('INVALID_ASSET', 'Embedded image could not be decoded'))
    image.src = src
  })
}

export async function hydrateUnpackedFanzineInBrowser(
  unpacked: UnpackedFanzine
): Promise<HydratedZineDocument> {
  let fonts
  try {
    fonts = markRaw(await decodeFonts(unpacked.fonts))
  } catch {
    throw new FanzineFileError('INVALID_FONT', 'Cannot decode font')
  }
  const allocatedUrls: string[] = []
  try {
    const decoded = await Promise.all(
      Array.from(unpacked.assets.entries()).map(async ([assetId, asset]) => {
        const objectUrl = URL.createObjectURL(new Blob([asset.bytes], { type: asset.mimeType }))
        allocatedUrls.push(objectUrl)
        const { width, height } = await verifyDecodableImage(objectUrl)
        return [assetId, { src: objectUrl, naturalWidth: width, naturalHeight: height }] as const
      })
    )
    const resolvedAssets = new Map<string, HydratedAssetInfo>(decoded)
    const hydrated = hydrateZineDocumentToState(unpacked.document, (assetId) => {
      const resolved = resolvedAssets.get(assetId)
      if (!resolved) {
        throw new FanzineFileError('MISSING_ASSET', `Hydrated asset missing for ${assetId}`)
      }
      return resolved
    })
    return { ...hydrated, fonts }
  } catch (error) {
    for (const url of allocatedUrls) URL.revokeObjectURL(url)
    throw error
  }
}
