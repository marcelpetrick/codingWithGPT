import {
  ZINE_A4_H_MM,
  ZINE_A4_W_MM,
  ZINE_PAGE_H,
  ZINE_PAGE_W,
} from '../../shared/fanzine/document.js'
import { PAGE_IDS, type PageId, type ZineElement, type ZineState } from '../types/zine.js'

export function mapPages<T>(build: (pageId: PageId) => T): Record<PageId, T> {
  return Object.fromEntries(PAGE_IDS.map((pageId) => [pageId, build(pageId)])) as Record<PageId, T>
}

export function getPageElements(state: ZineState, pageId: PageId): ZineElement[] {
  return (state.pageElementIds[pageId] ?? [])
    .map((id) => state.elements[id])
    .filter((element): element is ZineElement => Boolean(element))
}

export const A4_W_MM = ZINE_A4_W_MM
export const A4_H_MM = ZINE_A4_H_MM

export const PANEL_W_MM = A4_W_MM / 4
export const PANEL_H_MM = A4_H_MM / 2

export const PAGE_W = ZINE_PAGE_W
export const PAGE_H = ZINE_PAGE_H

// The store works in page units (PAGE_W = 1000). Everything shown to the user is in mm,
// and type sizes in points.
const MM_PER_UNIT = PANEL_W_MM / PAGE_W
const PT_PER_UNIT = MM_PER_UNIT * (72 / 25.4)

export const SAFE_MARGIN_MM = 5
export const SAFE_MARGIN = SAFE_MARGIN_MM / MM_PER_UNIT

export const PX_PER_MM = 96 / 25.4
const EXPORT_DPI = 300
export const EXPORT_PIXEL_RATIO = EXPORT_DPI / 96
export const MAX_IMAGE_LONG_EDGE = 2400

export type DigitalPdfLayout = 'pages' | 'spreads'
export type SocialCarouselAspect = '4:5' | '1:1' | '9:16'
export type SocialCarouselBackdrop = 'studio' | 'paper' | 'white'

export const PRINT_PDF_FILENAME = 'fanzine-a4.pdf'

export const DIGITAL_PDF_FILENAMES: Record<DigitalPdfLayout, string> = {
  pages: 'fanzine-digital.pdf',
  spreads: 'fanzine-digital-spreads.pdf',
}

export const SOCIAL_CAROUSEL_FILENAME = 'fanzine-carousel.zip'

export type ImpositionSlot = {
  col: number
  row: number
  rotation: 0 | 180
}

export const IMPOSITION_SLOTS: Record<PageId, ImpositionSlot> = {
  'p6': { col: 0, row: 0, rotation: 180 },
  'p5': { col: 1, row: 0, rotation: 180 },
  'p4': { col: 2, row: 0, rotation: 180 },
  'p3': { col: 3, row: 0, rotation: 180 },
  'back-cover': { col: 0, row: 1, rotation: 0 },
  'front-cover': { col: 1, row: 1, rotation: 0 },
  'p1': { col: 2, row: 1, rotation: 0 },
  'p2': { col: 3, row: 1, rotation: 0 },
}

export const IMPOSED_PAGE_IDS = Object.keys(IMPOSITION_SLOTS) as PageId[]

export function getImposedGroupTransform(slot: ImpositionSlot) {
  if (slot.rotation === 180) {
    return {
      x: (slot.col + 1) * PANEL_W_MM,
      y: PANEL_H_MM,
      rotation: 180 as const,
    }
  }

  return {
    x: slot.col * PANEL_W_MM,
    y: slot.row * PANEL_H_MM,
    rotation: 0 as const,
  }
}

export function clampToPage(value: number, max: number) {
  if (Number.isNaN(value)) return 0
  return Math.min(Math.max(value, -max), max * 2)
}

export function unitsToMm(units: number) {
  return units * MM_PER_UNIT
}

export function mmToUnits(mm: number) {
  return mm / MM_PER_UNIT
}

export function unitsToPt(units: number) {
  return units * PT_PER_UNIT
}

export function ptToUnits(pt: number) {
  return pt / PT_PER_UNIT
}

export type ElementBox = {
  x: number
  y: number
  width: number
  height: number
  rotation: number
}

// What an element covers on the page. Konva rotates the editor's elements around
// their top-left corner, so a rotated element's visible bounds are not its x/y box.
export function getRotatedBounds(box: ElementBox) {
  const radians = (box.rotation * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const xs = [0, box.width * cos, box.width * cos - box.height * sin, -box.height * sin]
  const ys = [0, box.width * sin, box.width * sin + box.height * cos, box.height * cos]

  return {
    left: box.x + Math.min(...xs),
    right: box.x + Math.max(...xs),
    top: box.y + Math.min(...ys),
    bottom: box.y + Math.max(...ys),
  }
}

export function formatMmSize(widthUnits: number, heightUnits: number) {
  return `${Math.round(unitsToMm(widthUnits))} × ${Math.round(unitsToMm(heightUnits))} mm`
}

// A line has a length and no height: "50 mm".
export function formatElementSize(type: string, widthUnits: number, heightUnits: number) {
  return type === 'line'
    ? `${Math.round(unitsToMm(widthUnits))} mm`
    : formatMmSize(widthUnits, heightUnits)
}

export const PANEL_SIZE_LABEL = formatMmSize(PAGE_W, PAGE_H)

// Reading order as spreads: pages that touch face each other in the folded zine.
// The covers have no facing page.
export const READING_SPREADS: ReadonlyArray<readonly [PageId | null, PageId | null]> = [
  [null, 'front-cover'],
  ['p1', 'p2'],
  ['p3', 'p4'],
  ['p5', 'p6'],
  ['back-cover', null],
]

export function getFacingPageId(pageId: PageId): PageId | null {
  for (const [left, right] of READING_SPREADS) {
    if (left === pageId) return right
    if (right === pageId) return left
  }

  return null
}

export function getPageSide(pageId: PageId): 'left' | 'right' {
  return READING_SPREADS.some(([left]) => left === pageId) ? 'left' : 'right'
}
