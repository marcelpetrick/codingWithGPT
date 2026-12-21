import type { ALLOWED_ASSET_MIME_TYPES } from '../shared/fanzine/image_mime.js'
import type {
  ZINE_FORMATS,
  ZINE_IMAGE_FILTERS,
  ZINE_PAGE_IDS,
  ZINE_PAGE_TEXTURES,
  ZINE_PAPER_SIZES,
  ZINE_PATTERN_KINDS,
} from '../shared/fanzine/document.js'

export type AllowedAssetMimeType = (typeof ALLOWED_ASSET_MIME_TYPES)[number]

export type ZineFormat = (typeof ZINE_FORMATS)[number]

export type ZinePaperSize = (typeof ZINE_PAPER_SIZES)[number]

export type ZinePageId = (typeof ZINE_PAGE_IDS)[number]

export type ZinePageTexture = (typeof ZINE_PAGE_TEXTURES)[number]

export type ZineImageFilter = (typeof ZINE_IMAGE_FILTERS)[number]

export type ZinePatternKind = (typeof ZINE_PATTERN_KINDS)[number]

export type ZinePageStyle = {
  backgroundColor: string
  texture: ZinePageTexture
}

export type ZineShapeImageFill = {
  src: string
  fileName?: string
  naturalWidth: number
  naturalHeight: number
  filter?: ZineImageFilter
  risographColor?: string
}

export type ZineBaseDocumentElement = {
  id: string
  x: number
  y: number
  width: number
  height: number
  rotation: number
  opacity: number
}

export type ZineDocumentTextElement<TFont extends string = string> = ZineBaseDocumentElement & {
  type: 'text'
  text: string
  fontFamily: TFont
  fontSize: number
  fontStyle: 'normal' | 'bold' | 'italic'
  fill: string
  align: 'left' | 'center' | 'right'
  lineHeight: number
}

export type ZineDocumentImageElement = ZineBaseDocumentElement & {
  type: 'image'
  src: string
  fileName?: string
  naturalWidth: number
  naturalHeight: number
  filter?: ZineImageFilter
  risographColor?: string
}

export type ZineDocumentRectElement = ZineBaseDocumentElement & {
  type: 'rect'
  fill: string
  fillImage?: ZineShapeImageFill
  stroke: string
  strokeWidth: number
}

export type ZineDocumentCircleElement = ZineBaseDocumentElement & {
  type: 'circle'
  fill: string
  fillImage?: ZineShapeImageFill
  stroke: string
  strokeWidth: number
}

export type ZineDocumentShapeElement = ZineDocumentRectElement | ZineDocumentCircleElement

export type ZineDocumentLineElement = ZineBaseDocumentElement & {
  type: 'line'
  stroke: string
  strokeWidth: number
  dash?: 'dashed' | 'dotted'
}

export type ZineDocumentPatternElement = ZineBaseDocumentElement & {
  type: 'pattern'
  pattern: ZinePatternKind
  spacing: number
  stroke: string
  strokeWidth: number
}

export type ZineDocumentElement<TFont extends string = string> =
  | ZineDocumentTextElement<TFont>
  | ZineDocumentImageElement
  | ZineDocumentShapeElement
  | ZineDocumentLineElement
  | ZineDocumentPatternElement

export type ZineDocumentPage<TFont extends string = string> = {
  id: ZinePageId
  style: ZinePageStyle
  elements: ZineDocumentElement<TFont>[]
}

export type ImagePruningCutoffs = {
  cutoff: string
  reservationCutoff: string
}

export type ZineAssetRecord = {
  id: string
  path: string
  mimeType: AllowedAssetMimeType
  bytes: number
  naturalWidth?: number
  naturalHeight?: number
  fileName?: string
}

export type ZineDocumentV1<TFont extends string = string> = {
  schemaVersion: 1
  format: ZineFormat
  paperSize: ZinePaperSize
  pageUnits: {
    width: number
    height: number
  }
  metadata: {
    title: string
    createdAt: string
    updatedAt: string
    locale?: string
  }
  print: {
    guides: boolean
    safeMargins: boolean
  }
  pages: ZineDocumentPage<TFont>[]
  assets: Record<string, ZineAssetRecord>
}

export type ZineDocumentErrorCode =
  'UNSUPPORTED_VERSION' | 'UNSUPPORTED_FORMAT' | 'INVALID_DOCUMENT' | 'INVALID_ASSET'

export type ZineDocumentWarningCode = 'UNKNOWN_TEXTURE' | 'UNKNOWN_FILTER' | 'UNKNOWN_LINE_DASH'

export type ZineDocumentWarning = {
  code: ZineDocumentWarningCode
  value: string
}

export type ParseZineDocumentOptions<TFont extends string = string> = {
  maxElementCount?: number
  resolveFontFamily?: (trimmedFontFamily: string) => TFont
  onWarning?: (warning: ZineDocumentWarning) => void
}

export type ParsedZineDocument<TFont extends string = string> = {
  document: ZineDocumentV1<TFont>
  referencedAssetIds: Set<string>
  elementCount: number
  filledPageCount: number
}

// In v2 a text element's fontFamily can refer to an exact face as fz-<sha256>.
// The digest is the key in fonts. Notices travel inline with the face metadata.
export type BundledFontRef = `fz-${string}`
export type BundledFontRecord = {
  family: string
  style: string
  weight: number
  bytes: number
  path: string
  notices: string[]
}

export type ZineDocumentV2<TFont extends string = string> = Omit<
  ZineDocumentV1<TFont>,
  'schemaVersion'
> & {
  schemaVersion: 2
  fonts: Record<string, BundledFontRecord>
}

export type ZineDocument<TFont extends string = string> =
  ZineDocumentV1<TFont> | ZineDocumentV2<TFont>
