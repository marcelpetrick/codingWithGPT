import {
  type PageId,
  type PageStyle,
  type RectElement,
  type TextElement,
  type ZineElement,
  type ZineElementDraft,
  type ZineState,
} from '../types/zine.js'
import { A4_H_MM, A4_W_MM, PAGE_H, PAGE_W, SAFE_MARGIN, mapPages } from './zine_layout.js'

export const HOUSE_ZINE_TEMPLATE_ID = 'house' as const

export const HOUSE_ZINE_PDF_IMAGE_SRCS = [
  '/images/house/cover.webp',
  '/images/house/arch.webp',
  '/images/house/market.webp',
  '/images/house/bar.webp',
] as const

export type HouseZineCopy = {
  p1Title: string
  p1Footer: string
  p2Title: string
  p2Body: string
  p2Spec: string
  p3Title: string
  p3Body: string
  p4Title: string
  p4Body: string
  p5Title: string
  p5Body: string
  p5BackLabel: string
  p5FrontLabel: string
  p6Title: string
  p6StepA: string
  p6StepB: string
  p6StepC: string
  p7Title: string
  p7Body: string
  p8Title: string
  p8Url: string
  p8Body: string
}

const TRANSLATED_COPY_KEYS = [
  'p1Title',
  'p1Footer',
  'p2Title',
  'p2Body',
  'p2Spec',
  'p3Title',
  'p3Body',
  'p4Title',
  'p4Body',
  'p5Title',
  'p5Body',
  'p6Title',
  'p6StepA',
  'p6StepB',
  'p6StepC',
  'p7Title',
  'p7Body',
  'p8Title',
  'p8Body',
] as const

export function buildHouseZineCopy(
  t: (key: string) => string,
  pageShortLabel: (pageId: PageId) => string
): HouseZineCopy {
  const translated = Object.fromEntries(
    TRANSLATED_COPY_KEYS.map((key) => [key, t(`home.houseZine.${key}`)])
  )
  return {
    ...translated,
    p5BackLabel: pageShortLabel('back-cover'),
    p5FrontLabel: pageShortLabel('front-cover'),
    p8Url: 'fanzines.app',
  } as HouseZineCopy
}

type RectDraftInput = Partial<Omit<RectElement, 'id' | 'type' | 'pageId'>> &
  Pick<RectElement, 'x' | 'y' | 'width' | 'height'>

type TextDraftInput = Partial<Omit<TextElement, 'id' | 'type' | 'pageId'>> &
  Pick<TextElement, 'y' | 'height' | 'text' | 'fontFamily' | 'fontSize'>

// Builds the 8-page drafts and page styles for "Número 0 · La hoja de la casa", shared by
// the Home PDF export and the `/editor?template=house` starter.
export function createHouseZineDrafts(copy: HouseZineCopy): {
  pages: Record<PageId, ZineElementDraft[]>
  pageStyles: Record<PageId, PageStyle>
} {
  const pages = mapPages<ZineElementDraft[]>(() => [])
  const pageStyles = mapPages<PageStyle>(() => ({
    backgroundColor: '#ffffff',
    texture: 'paper-grain',
  }))
  pageStyles.p5 = { backgroundColor: '#e8612f', texture: 'paper-grain' }
  pageStyles['back-cover'] = { backgroundColor: '#151716', texture: 'paper-grain' }

  const pad = SAFE_MARGIN + 24
  const innerW = PAGE_W - pad * 2

  const addRect = (pageId: PageId, attrs: RectDraftInput) =>
    pages[pageId].push({
      type: 'rect',
      rotation: 0,
      opacity: 1,
      fill: '#e3e4e1',
      stroke: 'transparent',
      strokeWidth: 0,
      ...attrs,
    })

  const addText = (pageId: PageId, attrs: TextDraftInput) =>
    pages[pageId].push({
      type: 'text',
      x: pad,
      width: innerW,
      rotation: 0,
      opacity: 1,
      fontStyle: 'normal',
      fill: '#151716',
      align: 'left',
      lineHeight: 1.2,
      ...attrs,
    })

  const addPageNum = (pageId: PageId, num: string, fill = '#6c706d') =>
    addText(pageId, {
      y: pad,
      height: 44,
      text: num,
      fontFamily: 'IBM Plex Mono',
      fontSize: 30,
      fill,
    })

  const addHeroPhoto = (
    pageId: PageId,
    heightRatio: number,
    fileName: string,
    naturalWidth: number,
    naturalHeight: number
  ) =>
    addRect(pageId, {
      x: 0,
      y: 0,
      width: PAGE_W,
      height: Math.round(PAGE_H * heightRatio),
      fillImage: {
        src: `/images/house/${fileName}`,
        fileName,
        naturalWidth,
        naturalHeight,
        filter: 'none',
      },
    })

  // Page 1 (Front cover)
  addHeroPhoto('front-cover', 0.72, 'cover.webp', 960, 1708)
  addText('front-cover', {
    y: Math.round(PAGE_H * 0.76),
    height: 180,
    text: copy.p1Title,
    fontFamily: 'Bricolage Grotesque',
    fontSize: 64,
    fontStyle: 'bold',
    lineHeight: 1.05,
  })
  addText('front-cover', {
    y: PAGE_H - 96,
    height: 44,
    text: copy.p1Footer,
    fontFamily: 'IBM Plex Mono',
    fontSize: 28,
    fill: '#6c706d',
  })

  // Page 2 (p1)
  addPageNum('p1', '02')
  addText('p1', {
    y: pad + 72,
    height: 220,
    text: copy.p2Title,
    fontFamily: 'Bricolage Grotesque',
    fontSize: 78,
    fontStyle: 'bold',
    lineHeight: 1.02,
  })
  addText('p1', {
    y: pad + 310,
    height: 360,
    text: copy.p2Body,
    fontFamily: 'Instrument Sans',
    fontSize: 38,
    lineHeight: 1.45,
  })
  addText('p1', {
    y: PAGE_H - 96,
    height: 44,
    text: copy.p2Spec,
    fontFamily: 'IBM Plex Mono',
    fontSize: 28,
    fill: '#6c706d',
  })

  // Page 3 (p2)
  addPageNum('p2', '03')
  addText('p2', {
    y: pad + 72,
    height: 210,
    text: copy.p3Title,
    fontFamily: 'Bricolage Grotesque',
    fontSize: 72,
    fontStyle: 'bold',
    lineHeight: 1.04,
  })
  addText('p2', {
    y: pad + 296,
    height: 280,
    text: copy.p3Body,
    fontFamily: 'Instrument Sans',
    fontSize: 36,
    lineHeight: 1.45,
  })
  const swatchGap = 24
  const swatchW = Math.floor((innerW - swatchGap * 2) / 3)
  const swatchY = PAGE_H - pad - 290
  addRect('p2', { x: pad, y: swatchY, width: swatchW, height: 290, fill: '#e8612f' })
  addRect('p2', {
    x: pad + swatchW + swatchGap,
    y: swatchY,
    width: swatchW,
    height: 290,
    fillImage: {
      src: '/images/house/arch.webp',
      fileName: 'arch.webp',
      naturalWidth: 480,
      naturalHeight: 640,
      filter: 'none',
    },
  })
  addRect('p2', {
    x: pad + (swatchW + swatchGap) * 2,
    y: swatchY,
    width: swatchW,
    height: 290,
    fill: '#1d3f36',
  })

  // Page 4 (p3)
  addHeroPhoto('p3', 0.68, 'market.webp', 1040, 832)
  addText('p3', {
    y: Math.round(PAGE_H * 0.72),
    height: 160,
    text: copy.p4Title,
    fontFamily: 'Bricolage Grotesque',
    fontSize: 60,
    fontStyle: 'bold',
    lineHeight: 1.08,
  })
  addText('p3', {
    y: Math.round(PAGE_H * 0.87),
    height: 110,
    text: copy.p4Body,
    fontFamily: 'Instrument Sans',
    fontSize: 36,
    fill: '#6c706d',
    lineHeight: 1.35,
  })

  // Page 5 (p4)
  addPageNum('p4', '05')
  addText('p4', {
    y: pad + 72,
    height: 220,
    text: copy.p5Title,
    fontFamily: 'Bricolage Grotesque',
    fontSize: 68,
    fontStyle: 'bold',
    lineHeight: 1.05,
  })
  addText('p4', {
    y: pad + 310,
    height: 240,
    text: copy.p5Body,
    fontFamily: 'Instrument Sans',
    fontSize: 36,
    lineHeight: 1.45,
  })
  const gridH = Math.round((innerW * A4_H_MM) / A4_W_MM)
  const cellW = Math.floor(innerW / 4)
  const cellH = Math.floor(gridH / 2)
  const gridY = PAGE_H - pad - cellH * 2
  const gridCells = [
    ['6', '5', '4', '3'],
    [copy.p5BackLabel, copy.p5FrontLabel, '1', '2'],
  ]
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      const cx = pad + col * cellW
      const cy = gridY + row * cellH
      const isCover = row === 1 && col === 1
      const isWord = row === 1 && col < 2
      const isTopRow = row === 0
      addRect('p4', {
        x: cx,
        y: cy,
        width: cellW,
        height: cellH,
        fill: isCover ? '#fce7df' : '#ffffff',
        stroke: '#00a3ff',
        strokeWidth: 3,
      })
      addText('p4', {
        x: isTopRow ? cx + cellW : cx,
        y: isTopRow
          ? cy + Math.round(cellH / 2 + 22)
          : cy + Math.round(cellH / 2 - (isWord ? 14 : 22)),
        width: cellW,
        height: 48,
        rotation: isTopRow ? 180 : 0,
        text: isWord ? gridCells[row][col].toUpperCase() : gridCells[row][col],
        fontFamily: isWord ? 'IBM Plex Mono' : 'Bricolage Grotesque',
        fontSize: isWord ? 24 : 38,
        fontStyle: 'bold',
        fill: isCover ? '#d35223' : isTopRow ? '#6c706d' : '#151716',
        align: 'center',
        lineHeight: 1.1,
      })
    }
  }
  addRect('p4', {
    x: pad,
    y: gridY,
    width: cellW * 4,
    height: cellH * 2,
    fill: 'transparent',
    stroke: '#151716',
    strokeWidth: 4,
  })
  addRect('p4', {
    x: pad + cellW,
    y: gridY + cellH - 3,
    width: cellW * 2,
    height: 6,
    fill: '#e8612f',
  })

  // Page 6 (p5 — orange accent page)
  addPageNum('p5', '06', '#151716')
  addText('p5', {
    y: pad + 72,
    height: 240,
    text: copy.p6Title,
    fontFamily: 'Bricolage Grotesque',
    fontSize: 74,
    fontStyle: 'bold',
    lineHeight: 1.02,
  })
  ;[copy.p6StepA, copy.p6StepB, copy.p6StepC].forEach((step, index) => {
    addText('p5', {
      y: PAGE_H - pad - 280 + index * 92,
      height: 68,
      text: `${String.fromCharCode(97 + index)}   ${step}`,
      fontFamily: 'Instrument Sans',
      fontSize: 40,
      fontStyle: 'bold',
    })
  })

  // Page 7 (p6)
  addHeroPhoto('p6', 0.68, 'bar.webp', 960, 768)
  addText('p6', {
    y: Math.round(PAGE_H * 0.72),
    height: 110,
    text: copy.p7Title,
    fontFamily: 'Bricolage Grotesque',
    fontSize: 60,
    fontStyle: 'bold',
    lineHeight: 1.08,
  })
  addText('p6', {
    y: Math.round(PAGE_H * 0.83),
    height: 160,
    text: copy.p7Body,
    fontFamily: 'Instrument Sans',
    fontSize: 36,
    lineHeight: 1.38,
  })

  // Page 8 (Back cover — ink black)
  addPageNum('back-cover', '08', '#9ca39f')
  addText('back-cover', {
    y: PAGE_H - pad - 340,
    height: 120,
    text: copy.p8Title,
    fontFamily: 'Bricolage Grotesque',
    fontSize: 88,
    fontStyle: 'bold',
    fill: '#f5f6f4',
    lineHeight: 1.02,
  })
  addText('back-cover', {
    y: PAGE_H - pad - 200,
    height: 52,
    text: copy.p8Url,
    fontFamily: 'IBM Plex Mono',
    fontSize: 38,
    fill: '#ff9468',
  })
  addText('back-cover', {
    y: PAGE_H - pad - 124,
    height: 110,
    text: copy.p8Body,
    fontFamily: 'Instrument Sans',
    fontSize: 36,
    fill: '#b4bab6',
    lineHeight: 1.4,
  })

  return { pages, pageStyles }
}

// Builds a real 8-page ZineState for "Número 0 · La hoja de la casa" so clicking
// "Print this sheet" on Home exports a genuine printable landscape A4 PDF with
// 180° top-row imposition and cut/fold guides via `exportZinePdf`.
export function createHouseZineState(copy: HouseZineCopy): ZineState {
  const { pages, pageStyles } = createHouseZineDrafts(copy)
  const elements: Record<string, ZineElement> = {}
  let counter = 0

  const pageElementIds = mapPages((pageId) =>
    pages[pageId].map((draft) => {
      const id = `house-${draft.type}-${++counter}`
      elements[id] = { ...draft, id, pageId } as ZineElement
      return id
    })
  )

  return {
    selectedPageId: 'front-cover',
    selectedElementId: null,
    elements,
    pageElementIds,
    pageStyles,
    previewGuides: true,
    exportGuides: true,
    exportSafeMargins: true,
  }
}
