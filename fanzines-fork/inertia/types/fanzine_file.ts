import type { FontOption, PageId, PageStyle, ZineDocumentMeta, ZineElement } from './zine.js'
import type {
  AllowedAssetMimeType,
  ZineAssetRecord,
  ZineDocumentElement as SharedZineDocumentElement,
  ZineDocumentPage as SharedZineDocumentPage,
  BundledFontRecord,
  BundledFontRef,
  ZineDocumentV2,
  ZineDocumentV1 as SharedZineDocumentV1,
  ZineFormat,
  ZinePaperSize,
} from '../../types/fanzine.js'
import { ALLOWED_ASSET_MIME_TYPES } from '../../shared/fanzine/image_mime.js'
import {
  FANZINE_SCHEMA_VERSION,
  MAX_ZINE_DOCUMENT_ELEMENT_COUNT,
  ZINE_FORMATS,
  ZINE_PAPER_SIZES,
} from '../../shared/fanzine/document.js'

export {
  ALLOWED_ASSET_MIME_TYPES,
  FANZINE_SCHEMA_VERSION,
  ZINE_FORMATS,
  ZINE_PAPER_SIZES,
  type AllowedAssetMimeType,
  type ZineAssetRecord,
  type ZineFormat,
  type ZinePaperSize,
}

export const FANZINE_CONTAINER_VERSION = 1 as const
export const FANZINE_MIME_TYPE = 'application/vnd.fanzines+zip' as const
export const FANZINE_EXTENSION = '.fanzine' as const
export const FANZINE_DEFAULT_FILENAME = 'fanzine.fanzine' as const

export const MAX_FANZINE_ARCHIVE_BYTES = 100 * 1024 * 1024
export const MAX_FANZINE_UNCOMPRESSED_BYTES = 150 * 1024 * 1024
export const MAX_FANZINE_ENTRY_COUNT = 256
export const MAX_FANZINE_ASSET_BYTES = 30 * 1024 * 1024
export const MAX_FANZINE_JSON_BYTES = 2 * 1024 * 1024
export const MAX_FANZINE_PREVIEW_BYTES = 5 * 1024 * 1024
export const MAX_FANZINE_ELEMENT_COUNT = MAX_ZINE_DOCUMENT_ELEMENT_COUNT

export type FanzineManifest = {
  containerVersion: 1
  schemaVersion: 1 | 2
  type: typeof FANZINE_MIME_TYPE
  app: {
    name: 'fanzines.app'
  }
  entry: 'zine.json'
  preview: 'preview/cover.webp' | 'preview/cover.png' | null
  title: string
  format: ZineFormat
  paperSize: ZinePaperSize
  pageCount: number
  elementCount: number
  assetCount: number
  createdAt: string
  updatedAt: string
}

export type ZineDocumentElement = SharedZineDocumentElement<FontOption>
export type ZineDocumentPage = SharedZineDocumentPage<FontOption>
export type ZineDocumentV1 = SharedZineDocumentV1<FontOption>

export type PortableDocument = ZineDocumentV1 | ZineDocumentV2<FontOption>
export type BundledFont = {
  ref: BundledFontRef
  record: BundledFontRecord
  data: Uint8Array<ArrayBuffer>
}
export type LoadedFont = BundledFont & { face: FontFace; fromLibrary?: boolean }

export type FanzineAssetData = {
  id: string
  path: string
  mimeType: AllowedAssetMimeType
  bytes: Uint8Array<ArrayBuffer>
}

export type FanzinePreviewData = {
  path: 'preview/cover.webp' | 'preview/cover.png'
  mimeType: 'image/webp' | 'image/png'
  bytes: Uint8Array<ArrayBuffer>
}

export type FanzineImportWarning = {
  code: 'UNKNOWN_FONT' | 'UNKNOWN_TEXTURE' | 'UNKNOWN_FILTER' | 'UNKNOWN_LINE_DASH'
  value: string
}

export type FanzineFileErrorCode =
  | 'FILE_TOO_LARGE'
  | 'INVALID_ARCHIVE'
  | 'ARCHIVE_LIMIT_EXCEEDED'
  | 'UNSAFE_PATH'
  | 'MISSING_MANIFEST'
  | 'INVALID_MANIFEST'
  | 'UNSUPPORTED_VERSION'
  | 'UNSUPPORTED_FORMAT'
  | 'MISSING_DOCUMENT'
  | 'INVALID_DOCUMENT'
  | 'MISSING_ASSET'
  | 'INVALID_FONT'
  | 'INVALID_ASSET'

export type UnpackedFanzine = {
  manifest: FanzineManifest
  document: PortableDocument
  fonts: BundledFont[]
  assets: Map<string, FanzineAssetData>
  preview: FanzinePreviewData | null
  warnings: FanzineImportWarning[]
}

export type HydratedZineDocument = {
  fonts?: LoadedFont[]
  elements: Record<string, ZineElement>
  pageElementIds: Record<PageId, string[]>
  pageStyles: Record<PageId, PageStyle>
  exportGuides: boolean
  exportSafeMargins: boolean
  documentMeta: ZineDocumentMeta
}
