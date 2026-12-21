import {
  DEFAULT_ZINE_PAGE_STYLE,
  DEFAULT_ZINE_RISOGRAPH_COLOR,
  ZINE_IMAGE_FILTERS,
  ZINE_NO_PAINT,
  ZINE_PAGE_IDS,
  ZINE_PAGE_TEXTURES,
} from '../../shared/fanzine/document.js'
import type {
  ZineBaseDocumentElement,
  ZineDocumentCircleElement,
  ZineDocumentImageElement,
  ZineDocumentLineElement,
  ZineDocumentPatternElement,
  ZineDocumentRectElement,
  ZineDocumentTextElement,
  ZineImageFilter,
  ZinePageId,
  ZinePageStyle,
  ZinePageTexture,
  ZinePatternKind,
  ZineShapeImageFill,
} from '../../types/fanzine.js'
import type { LoadedFont } from './fanzine_file.js'
import { FONT_OPTIONS, type FontOption } from '../utils/zine_fonts.js'

export { FONT_OPTIONS, type FontOption }

export const PAGE_IDS = ZINE_PAGE_IDS
export type PageId = ZinePageId

export function getPageNumber(pageId: PageId): number | null {
  return pageId === 'front-cover' || pageId === 'back-cover' ? null : PAGE_IDS.indexOf(pageId)
}

export const TEXT_COLOR_OPTIONS = ['#0b0a09', '#ffffff', '#d25a36', '#e9ff5c', '#2f5bea'] as const

export const PAGE_TEXTURES = ZINE_PAGE_TEXTURES
export type PageTexture = ZinePageTexture

export const IMAGE_FILTERS = ZINE_IMAGE_FILTERS
export type ImageFilter = ZineImageFilter

export const RISOGRAPH_COLORS = ['#d22f3c', '#1f57c3', '#ff6b2b', '#1b8a5a', '#0b0a09'] as const
export const DEFAULT_RISOGRAPH_COLOR = DEFAULT_ZINE_RISOGRAPH_COLOR

export type PageStyle = ZinePageStyle
export const DEFAULT_PAGE_STYLE = DEFAULT_ZINE_PAGE_STYLE

export const PAGE_COLOR_OPTIONS = [
  '#ffffff',
  '#f4f0e8',
  '#ebe5d8',
  '#dfcfb8',
  '#e9ff5c',
  '#141210',
] as const

export const NO_PAINT = ZINE_NO_PAINT

export type ShapeImageFill = ZineShapeImageFill
export type PatternKind = ZinePatternKind

type WithPageId<T> = T & { pageId: PageId }

export type BaseElement = WithPageId<ZineBaseDocumentElement>
export type ImageElement = WithPageId<ZineDocumentImageElement>
export type TextElement = WithPageId<ZineDocumentTextElement<FontOption>>
export type RectElement = WithPageId<ZineDocumentRectElement>
export type CircleElement = WithPageId<ZineDocumentCircleElement>
export type LineElement = WithPageId<ZineDocumentLineElement>

// The marks keep their spacing when the block is resized: a bigger block has more of them.
export type PatternElement = WithPageId<ZineDocumentPatternElement>

export type FillableShapeElement = RectElement | CircleElement
export type ShapeElement = FillableShapeElement | LineElement
export type ShapeKind = ShapeElement['type']

export const SHAPE_KINDS = ['rect', 'circle', 'line'] as const satisfies readonly ShapeKind[]

export type ZineElement = ImageElement | TextElement | ShapeElement | PatternElement

export function isFillableShapeElement(element: ZineElement): element is FillableShapeElement {
  return element.type === 'rect' || element.type === 'circle'
}

export function isShapeElement(element: ZineElement): element is ShapeElement {
  return isFillableShapeElement(element) || element.type === 'line'
}

export function getElementImageSrc(element?: ZineElement): string | null {
  if (!element) return null
  if (element.type === 'image') return element.src
  if (isFillableShapeElement(element) && element.fillImage) return element.fillImage.src
  return null
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never

export type ZineElementDraft = DistributiveOmit<ZineElement, 'id' | 'pageId'>

export type ZineDocumentMeta = {
  title: string
  createdAt: string | null
}

export type ZineState = {
  fonts?: LoadedFont[]
  selectedPageId: PageId
  selectedElementId: string | null
  elements: Record<string, ZineElement>
  pageElementIds: Record<PageId, string[]>
  pageStyles: Record<PageId, PageStyle>
  previewGuides: boolean
  exportGuides: boolean
  exportSafeMargins: boolean
  documentMeta?: ZineDocumentMeta
}

export type ZineSnapshot = {
  fonts?: LoadedFont[]
  elements: Record<string, ZineElement>
  pageElementIds: Record<PageId, string[]>
  pageStyles: Record<PageId, PageStyle>
  selectedPageId: PageId
  exportGuides: boolean
  exportSafeMargins: boolean
  documentMeta: ZineDocumentMeta
}

export type ImageBatchSkippedFile = {
  fileName: string
  reason: 'browser-only' | 'not-image' | 'load-error' | 'no-page'
}

export type ImageBatchInsertResult = {
  importedCount: number
  skippedFiles: ImageBatchSkippedFile[]
  largeFileCount: number
  overflowCount: number
}
