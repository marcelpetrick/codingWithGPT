import {
  NO_PAINT,
  type FontOption,
  type ImageFilter,
  type PatternKind,
  type ShapeImageFill,
  type TextElement,
  type ZineElementDraft,
} from '../types/zine.js'
import { PANEL_W_MM, mmToUnits, ptToUnits } from './zine_layout.js'
import { FAINT_GREY, PATTERN_PRESETS, RULE_GREY, SHAPE_INK } from './zine_shapes.js'

export const PAGE_LAYOUT_CATEGORIES = [
  'covers',
  'visual',
  'editorial',
  'structured',
  'paper',
] as const

export type PageLayoutCategory = (typeof PAGE_LAYOUT_CATEGORIES)[number]
export type PageLayoutCopy = (key: string) => string

export type PageLayout = {
  id: string
  category: PageLayoutCategory
  backgroundColor?: string
  build: (copy: PageLayoutCopy) => ZineElementDraft[]
}

const W = PANEL_W_MM
const LEFT = 8
const RIGHT = W - 8
const COLUMN = RIGHT - LEFT
const CARD_TEXT_X = 10
const CARD_TEXT_W = W - CARD_TEXT_X * 2

const INK = SHAPE_INK
const SUB = '#5a554e'
const ACCENT = '#d25a36'
const FOREST = '#1d3f36'
const DARK_INK = '#141210'
const CREAM_INK = '#eaf1ed'
const MUTED_ON_DARK = '#a7bdb4'
const CORAL_ON_DARK = '#ff9468'
const SOFT_BORDER = '#d6d0c4'
const WARM_TINT = '#f4f0e8'

type TemplatePlaceholderAsset = Pick<
  ShapeImageFill,
  'src' | 'fileName' | 'naturalWidth' | 'naturalHeight'
>

const placeholder = (
  fileName: string,
  naturalWidth: number,
  naturalHeight: number
): TemplatePlaceholderAsset => ({
  src: `/images/templates/${fileName}`,
  fileName,
  naturalWidth,
  naturalHeight,
})

const IMG = {
  photoSunlit: placeholder('photo-sunlit.webp', 480, 640),
  photoStreet: placeholder('photo-street.webp', 480, 720),
  botanicalSpecimen: placeholder('botanical-specimen.webp', 480, 673),
  recipeKitchen: placeholder('recipe-kitchen.webp', 480, 480),
  storybookScene: placeholder('storybook-scene.webp', 520, 346),
  comicAction: placeholder('comic-action.webp', 480, 721),
} as const satisfies Record<string, TemplatePlaceholderAsset>

export const TEMPLATE_PLACEHOLDER_IMAGE_SRCS = Object.values(IMG).map((image) => image.src)

const mm = mmToUnits
const PT_PER_MM = 72 / 25.4

type TextOptions = {
  baseline: number
  x?: number
  width?: number
  size: number
  font?: FontOption
  style?: TextElement['fontStyle']
  align?: TextElement['align']
  color?: string
  lineHeight?: number
}

// Konva centres each line in its line box, so the top of the box sits about a third
// of an em plus half a line above the baseline.
function text(value: string, options: TextOptions): ZineElementDraft {
  const lineHeight = options.lineHeight ?? 1.2
  const top = options.baseline - (0.35 + lineHeight / 2) * (options.size / PT_PER_MM)
  const fontSize = ptToUnits(options.size)

  return {
    type: 'text',
    text: value,
    x: mm(options.x ?? LEFT),
    y: mm(top),
    width: mm(options.width ?? COLUMN),
    height: value.split('\n').length * fontSize * lineHeight,
    rotation: 0,
    opacity: 1,
    fontFamily: options.font ?? 'Arial',
    fontSize,
    fontStyle: options.style ?? 'normal',
    fill: options.color ?? INK,
    align: options.align ?? 'left',
    lineHeight,
  }
}

const cardText = (value: string, options: TextOptions) =>
  text(value, { x: CARD_TEXT_X, width: CARD_TEXT_W, ...options })

function filledFrame(
  x: number,
  y: number,
  width: number,
  height: number,
  fill: string,
  stroke = INK,
  strokeWidth = 0.45,
  rotation = 0
): ZineElementDraft {
  return {
    type: 'rect',
    x: mm(x),
    y: mm(y),
    width: mm(width),
    height: mm(height),
    rotation,
    opacity: 1,
    fill,
    stroke,
    strokeWidth: mm(strokeWidth),
  }
}

const frame = (
  x: number,
  y: number,
  width: number,
  height: number,
  stroke = INK,
  strokeWidth = 0.45,
  rotation = 0
) => filledFrame(x, y, width, height, NO_PAINT, stroke, strokeWidth, rotation)

const bar = (x: number, y: number, width: number, height: number, fill = INK, rotation = 0) =>
  filledFrame(x, y, width, height, fill, NO_PAINT, 0, rotation)

type ImageShapeOptions = {
  stroke?: string
  strokeWidth?: number
  rotation?: number
  filter?: ImageFilter
  risographColor?: string
}

function imageShape(
  type: 'rect' | 'circle',
  x: number,
  y: number,
  width: number,
  height: number,
  asset: TemplatePlaceholderAsset,
  options: ImageShapeOptions = {}
): ZineElementDraft {
  const stroke = options.stroke ?? NO_PAINT
  return {
    type,
    x: mm(x),
    y: mm(y),
    width: mm(width),
    height: mm(height),
    rotation: options.rotation ?? 0,
    opacity: 1,
    fill: NO_PAINT,
    fillImage: {
      ...asset,
      ...(options.filter ? { filter: options.filter } : {}),
      ...(options.risographColor ? { risographColor: options.risographColor } : {}),
    },
    stroke,
    strokeWidth: mm(stroke === NO_PAINT ? 0 : (options.strokeWidth ?? 0.45)),
  }
}

const imageBox = (
  x: number,
  y: number,
  width: number,
  height: number,
  asset: TemplatePlaceholderAsset,
  options?: ImageShapeOptions
) => imageShape('rect', x, y, width, height, asset, options)

const imageCircle = (
  cx: number,
  cy: number,
  radius: number,
  asset: TemplatePlaceholderAsset,
  options?: ImageShapeOptions
) => imageShape('circle', cx - radius, cy - radius, radius * 2, radius * 2, asset, options)

const dot = (cx: number, cy: number, radius: number, fill = INK): ZineElementDraft => ({
  type: 'circle',
  x: mm(cx - radius),
  y: mm(cy - radius),
  width: mm(radius * 2),
  height: mm(radius * 2),
  rotation: 0,
  opacity: 1,
  fill,
  stroke: NO_PAINT,
  strokeWidth: 0,
})

const rule = (
  x1: number,
  x2: number,
  y: number,
  stroke = RULE_GREY,
  strokeWidth = 0.32
): ZineElementDraft => ({
  type: 'line',
  x: mm(x1),
  y: mm(y),
  width: mm(x2 - x1),
  height: 0,
  rotation: 0,
  opacity: 1,
  stroke,
  strokeWidth: mm(strokeWidth),
})

const pattern = (
  kind: PatternKind,
  x: number,
  y: number,
  width: number,
  height: number
): ZineElementDraft => ({
  type: 'pattern',
  pattern: kind,
  ...PATTERN_PRESETS[kind],
  x: mm(x),
  y: mm(y),
  width: mm(width),
  height: mm(height),
  rotation: 0,
  opacity: 1,
})

const range = (count: number) => Array.from({ length: count }, (_, index) => index)

function comicGrid(
  cols: number,
  rows: number,
  colGutter: number,
  rowGutter: number,
  strokeW: number
) {
  const panelW = (COLUMN - colGutter * (cols - 1)) / cols
  const panelH = (87 - rowGutter * (rows - 1)) / rows
  return range(rows).flatMap((row) =>
    range(cols).map((col) =>
      filledFrame(
        LEFT + col * (panelW + colGutter),
        9 + row * (panelH + rowGutter),
        panelW,
        panelH,
        '#ffffff',
        INK,
        strokeW
      )
    )
  )
}

const display = { font: 'Impact', lineHeight: 1.05 } as const
const editorialDisplay = { font: 'Bricolage Grotesque', style: 'bold', lineHeight: 1.06 } as const
const mono = { font: 'IBM Plex Mono', color: SUB } as const
const centered = { align: 'center' } as const

export const PAGE_LAYOUTS = [
  // ── Covers ──────────────────────────────────────────────────────────────
  {
    id: 'cover-classic',
    category: 'covers',
    build: (copy) => [
      text(copy('title'), { ...display, ...centered, baseline: 40, size: 26 }),
      text(copy('subtitle'), {
        ...centered,
        baseline: 49.5,
        size: 11.5,
        font: 'Georgia',
        style: 'italic',
        color: SUB,
      }),
      text(copy('byline'), { ...mono, ...centered, baseline: 92, size: 9.5 }),
    ],
  },
  {
    id: 'cover-issue',
    category: 'covers',
    build: (copy) => [
      text(copy('issue'), { ...mono, baseline: 13.5, size: 9, style: 'bold', width: COLUMN / 2 }),
      text(copy('date'), {
        ...mono,
        baseline: 13.5,
        size: 9,
        align: 'right',
        x: LEFT + COLUMN / 2,
        width: COLUMN / 2,
      }),
      text(copy('title'), { ...display, baseline: 43, size: 35, lineHeight: 1.04 }),
      text(copy('deck'), { baseline: 65, size: 10.5, color: SUB, lineHeight: 1.35 }),
      text(copy('footer'), { ...mono, baseline: 95, size: 8.5 }),
    ],
  },
  {
    id: 'cover-framed',
    category: 'covers',
    build: (copy) => [
      text(copy('title'), { ...editorialDisplay, ...centered, baseline: 17.5, size: 20 }),
      imageBox(8.5, 23, W - 17, 59, IMG.storybookScene, { stroke: INK, strokeWidth: 0.5 }),
      text(copy('by'), { ...mono, baseline: 93, size: 9, x: 9, width: 9 }),
      rule(18, W - 9, 93.5, INK, 0.35),
    ],
  },
  {
    id: 'cover-notebook',
    category: 'covers',
    build: (copy) => [
      frame(LEFT, 9.5, COLUMN, 86, INK, 0.48),
      text(copy('title'), { ...display, ...centered, baseline: 39, size: 23 }),
      rule(21, W - 21, 44, INK, 0.4),
      text(copy('edition'), { ...mono, ...centered, baseline: 51, size: 9 }),
      rule(17, W - 17, 81),
      rule(17, W - 17, 87),
    ],
  },
  {
    id: 'cover-planner',
    category: 'covers',
    build: (copy) => [
      bar(LEFT, 9, 14, 2.1, ACCENT),
      text(copy('kicker'), { ...mono, baseline: 16.5, size: 8 }),
      text(copy('title'), { ...editorialDisplay, baseline: 30, size: 26 }),
      rule(LEFT, RIGHT, 34.5, INK, 0.5),
      text(copy('date'), { ...mono, baseline: 43, size: 8.5, width: 12 }),
      rule(21, RIGHT, 43.5, RULE_GREY, 0.35),
      filledFrame(LEFT, 51, COLUMN, 42, '#ffffff', INK, 0.42),
      text(copy('focus'), {
        ...mono,
        baseline: 56.8,
        size: 8,
        style: 'bold',
        x: 11,
        width: COLUMN - 6,
      }),
      ...range(4).map((i) => rule(11, W - 11, 65 + i * 7.2, RULE_GREY, 0.28)),
    ],
  },
  {
    id: 'cover-photo',
    category: 'covers',
    build: (copy) => [
      text(copy('title'), { ...editorialDisplay, baseline: 16.5, size: 19 }),
      imageBox(LEFT, 21.5, COLUMN, 61.5, IMG.photoSunlit),
      text(copy('caption'), { ...mono, baseline: 90.5, size: 8, width: COLUMN * 0.68 }),
      text(copy('year'), {
        ...mono,
        align: 'right',
        baseline: 90.5,
        size: 8,
        x: LEFT + COLUMN * 0.68,
        width: COLUMN * 0.32,
      }),
    ],
  },
  {
    id: 'cover-comic',
    category: 'covers',
    build: (copy) => [
      text(copy('issue'), { ...mono, style: 'bold', baseline: 12.5, size: 8.5 }),
      text(copy('title'), { font: 'Bangers', baseline: 26, size: 29, lineHeight: 1.02 }),
      imageBox(LEFT, 31, COLUMN, 54, IMG.comicAction, {
        stroke: INK,
        strokeWidth: 0.85,
        filter: 'halftone',
      }),
      text(copy('author'), { ...mono, align: 'right', baseline: 93, size: 8.5 }),
    ],
  },
  {
    id: 'cover-poetry',
    category: 'covers',
    build: (copy) => [
      text(copy('title'), {
        ...centered,
        font: 'Instrument Serif',
        baseline: 34,
        size: 25,
        lineHeight: 1.08,
      }),
      rule(24, W - 24, 51, INK, 0.35),
      text(copy('subtitle'), {
        ...centered,
        font: 'Newsreader',
        style: 'italic',
        color: SUB,
        baseline: 59,
        size: 11,
        lineHeight: 1.3,
      }),
      text(copy('author'), { ...centered, ...mono, baseline: 91, size: 8.5 }),
    ],
  },
  {
    id: 'cover-punk',
    category: 'covers',
    build: (copy) => [
      bar(LEFT, 9, COLUMN, 3.2, INK),
      text(copy('kicker'), { font: 'Special Elite', color: SUB, baseline: 19, size: 8.5 }),
      text(copy('title'), { font: 'Anton', baseline: 35, size: 32, lineHeight: 1.0 }),
      imageBox(LEFT, 52, COLUMN, 33, IMG.photoStreet, {
        stroke: INK,
        strokeWidth: 0.9,
        filter: 'high-contrast',
      }),
      bar(LEFT, 88.5, 16, 2.2, ACCENT),
      text(copy('stamp'), { font: 'Special Elite', align: 'right', baseline: 95, size: 8.5 }),
    ],
  },
  {
    id: 'cover-recipe',
    category: 'covers',
    backgroundColor: ACCENT,
    build: (copy) => [
      cardText(copy('issue'), { font: 'IBM Plex Mono', color: INK, baseline: 14.5, size: 8.5 }),
      cardText(copy('title'), {
        ...editorialDisplay,
        color: INK,
        baseline: 28,
        size: 23,
        lineHeight: 1.04,
      }),
      imageCircle(W - 24, 66.5, 13.5, IMG.recipeKitchen, { stroke: INK, strokeWidth: 0.45 }),
      cardText(copy('footer'), { font: 'IBM Plex Mono', color: INK, baseline: 93, size: 8.5 }),
    ],
  },
  {
    id: 'cover-manifesto',
    category: 'covers',
    backgroundColor: DARK_INK,
    build: (copy) => [
      cardText(copy('title'), {
        font: 'Anton',
        color: '#ffffff',
        baseline: 24,
        size: 31,
        lineHeight: 0.98,
      }),
      bar(CARD_TEXT_X, 82.5, 16, 2.2, ACCENT),
      cardText(copy('footer'), {
        font: 'IBM Plex Mono',
        color: CREAM_INK,
        baseline: 93,
        size: 8.5,
      }),
    ],
  },
  {
    id: 'cover-herbarium',
    category: 'covers',
    build: (copy) => [
      imageBox(12, 12.5, W - 24, 57, IMG.botanicalSpecimen, {
        stroke: SOFT_BORDER,
        strokeWidth: 0.35,
      }),
      text(copy('title'), {
        ...centered,
        font: 'Instrument Serif',
        baseline: 81,
        size: 23,
        lineHeight: 1.08,
      }),
      text(copy('subtitle'), { ...centered, ...mono, baseline: 91.5, size: 8 }),
    ],
  },

  // ── Visual ──────────────────────────────────────────────────────────────
  {
    id: 'photo-caption',
    category: 'visual',
    build: (copy) => [
      imageBox(LEFT, 9, COLUMN, 73, IMG.photoStreet, { filter: 'bw' }),
      rule(LEFT, RIGHT, 86, RULE_GREY, 0.3),
      text(copy('caption'), { ...mono, baseline: 91.5, size: 8.5, lineHeight: 1.35 }),
    ],
  },
  {
    id: 'photo-pair',
    category: 'visual',
    build: (copy) => [
      imageBox(LEFT, 9, COLUMN, 34, IMG.photoSunlit),
      text(copy('topCaption'), { ...mono, baseline: 48.2, size: 8 }),
      imageBox(LEFT, 54, COLUMN, 34, IMG.photoStreet, { filter: 'bw' }),
      text(copy('bottomCaption'), { ...mono, baseline: 93.2, size: 8 }),
    ],
  },
  {
    id: 'photo-circle',
    category: 'visual',
    build: (copy) => [
      text(copy('folio'), { ...mono, baseline: 12.5, size: 8 }),
      imageCircle(W / 2, 41, 21.5, IMG.photoSunlit, {
        stroke: INK,
        strokeWidth: 0.45,
        filter: 'risograph',
        risographColor: '#d22f3c',
      }),
      text(copy('title'), { ...editorialDisplay, baseline: 72, size: 14, lineHeight: 1.12 }),
      text(copy('body'), {
        font: 'Instrument Sans',
        color: SUB,
        baseline: 84,
        size: 8.5,
        lineHeight: 1.38,
      }),
    ],
  },
  {
    id: 'recipe-photo',
    category: 'visual',
    build: (copy) => [
      text(copy('folio'), { ...mono, baseline: 12.5, size: 8 }),
      imageCircle(W / 2, 41.5, 22, IMG.recipeKitchen, { stroke: INK, strokeWidth: 0.45 }),
      text(copy('title'), { ...editorialDisplay, baseline: 73.5, size: 14.5, lineHeight: 1.12 }),
      text(copy('note'), {
        font: 'Instrument Sans',
        color: SUB,
        baseline: 84.5,
        size: 8.5,
        lineHeight: 1.38,
      }),
    ],
  },
  {
    id: 'specimen-plate',
    category: 'visual',
    build: (copy) => [
      imageBox(LEFT, 9, COLUMN, 54, IMG.botanicalSpecimen, {
        stroke: SOFT_BORDER,
        strokeWidth: 0.35,
      }),
      text(copy('title'), { font: 'Instrument Serif', baseline: 72, size: 17.5, lineHeight: 1.1 }),
      text(copy('meta'), { ...mono, baseline: 78.5, size: 7.8 }),
      rule(LEFT, RIGHT, 86.5, RULE_GREY, 0.3),
      rule(LEFT, RIGHT, 94, RULE_GREY, 0.3),
    ],
  },
  {
    id: 'field-spread',
    category: 'visual',
    build: (copy) => [
      text(copy('folio'), { ...mono, baseline: 12.5, size: 8 }),
      imageCircle(W / 2, 36.5, 19, IMG.botanicalSpecimen, {
        stroke: FOREST,
        strokeWidth: 0.45,
        filter: 'risograph',
        risographColor: '#1b8a5a',
      }),
      text(copy('title'), {
        ...centered,
        font: 'Instrument Serif',
        baseline: 65,
        size: 16.5,
        lineHeight: 1.12,
      }),
      text(copy('notes'), {
        ...centered,
        font: 'Instrument Sans',
        color: SUB,
        baseline: 74,
        size: 8.8,
        lineHeight: 1.4,
      }),
    ],
  },
  { id: 'comic-4-panel', category: 'visual', build: () => comicGrid(2, 2, 3.25, 3.25, 0.65) },
  { id: 'comic-3-strip', category: 'visual', build: () => comicGrid(1, 3, 0, 3, 0.65) },
  { id: 'comic-6-panel', category: 'visual', build: () => comicGrid(2, 3, 3.25, 3, 0.6) },
  {
    id: 'collage-mix',
    category: 'visual',
    build: (copy) => [
      text(copy('headline'), {
        font: 'Permanent Marker',
        baseline: 17.5,
        size: 16.5,
        lineHeight: 1.1,
      }),
      bar(LEFT, 20.5, 24, 2.4, INK),
      imageBox(12, 26.5, 34, 38, IMG.photoStreet, {
        stroke: INK,
        strokeWidth: 0.7,
        rotation: -3,
        filter: 'bw',
      }),
      imageBox(34, 54, 30, 34, IMG.photoSunlit, {
        stroke: INK,
        strokeWidth: 0.65,
        rotation: 2.5,
        filter: 'risograph',
        risographColor: '#d22f3c',
      }),
      text(copy('note'), {
        font: 'Special Elite',
        color: SUB,
        baseline: 85,
        size: 8.5,
        width: 22,
        lineHeight: 1.35,
      }),
    ],
  },

  // ── Editorial and text ──────────────────────────────────────────────────
  {
    id: 'title-body',
    category: 'editorial',
    build: (copy) => [
      text(copy('title'), { ...editorialDisplay, baseline: 18, size: 17.5 }),
      text(copy('body'), {
        baseline: 28,
        size: 9.8,
        font: 'Newsreader',
        color: SUB,
        lineHeight: 1.44,
      }),
      text(copy('folio'), { ...mono, ...centered, baseline: 97, size: 8, color: RULE_GREY }),
    ],
  },
  {
    id: 'pull-quote',
    category: 'editorial',
    build: (copy) => [
      bar(W / 2 - 5, 25, 10, 1.4, ACCENT),
      text(copy('quote'), {
        ...centered,
        baseline: 42,
        size: 15,
        font: 'Instrument Serif',
        style: 'italic',
        lineHeight: 1.3,
      }),
      text(copy('credit'), { ...mono, ...centered, baseline: 76, size: 8.5 }),
    ],
  },
  {
    id: 'two-part',
    category: 'editorial',
    build: (copy) =>
      (
        [
          ['firstTitle', 'firstBody', 17, 24],
          ['secondTitle', 'secondBody', 58, 65],
        ] as const
      ).flatMap(([titleKey, bodyKey, titleY, bodyY]) => [
        text(copy(titleKey), { ...editorialDisplay, baseline: titleY, size: 13 }),
        text(copy(bodyKey), {
          font: 'Instrument Sans',
          baseline: bodyY,
          size: 9.8,
          color: SUB,
          lineHeight: 1.4,
        }),
      ]),
  },
  {
    id: 'colophon',
    category: 'editorial',
    build: (copy) => [
      text(copy('title'), { ...editorialDisplay, ...centered, baseline: 55, size: 13 }),
      text(copy('credits'), { ...mono, ...centered, baseline: 79, size: 8.5, lineHeight: 1.55 }),
    ],
  },
  {
    id: 'colophon-dark',
    category: 'editorial',
    backgroundColor: FOREST,
    build: (copy) => [
      cardText(copy('folio'), {
        font: 'IBM Plex Mono',
        color: MUTED_ON_DARK,
        baseline: 14.5,
        size: 8,
      }),
      cardText(copy('title'), { ...editorialDisplay, color: CREAM_INK, baseline: 68, size: 20 }),
      cardText(copy('handle'), {
        font: 'IBM Plex Mono',
        color: CORAL_ON_DARK,
        baseline: 78,
        size: 9,
      }),
      cardText(copy('credits'), {
        font: 'Instrument Sans',
        color: MUTED_ON_DARK,
        baseline: 86,
        size: 8.2,
        lineHeight: 1.38,
      }),
    ],
  },
  {
    id: 'statement-dark',
    category: 'editorial',
    backgroundColor: DARK_INK,
    build: (copy) => [
      cardText(copy('folio'), {
        font: 'IBM Plex Mono',
        color: MUTED_ON_DARK,
        baseline: 14.5,
        size: 8,
      }),
      cardText(copy('statement'), {
        ...editorialDisplay,
        color: '#ffffff',
        baseline: 36,
        size: 20,
        lineHeight: 1.08,
      }),
      bar(CARD_TEXT_X, 74, 14, 2, ACCENT),
      cardText(copy('body'), {
        font: 'Instrument Sans',
        color: CREAM_INK,
        baseline: 83.5,
        size: 8.6,
        lineHeight: 1.38,
      }),
    ],
  },
  {
    id: 'numbered-point',
    category: 'editorial',
    build: (copy) => [
      bar(LEFT, 10, 11, 7.5, INK),
      text(copy('number'), {
        ...centered,
        font: 'IBM Plex Mono',
        style: 'bold',
        color: '#ffffff',
        size: 8.5,
        lineHeight: 1,
        baseline: 13.75 + (0.35 * 8.5) / PT_PER_MM,
        x: LEFT,
        width: 11,
      }),
      text(copy('title'), { ...editorialDisplay, baseline: 29, size: 18, lineHeight: 1.08 }),
      rule(LEFT, RIGHT, 48, INK, 0.45),
      text(copy('body'), {
        font: 'Instrument Sans',
        color: SUB,
        baseline: 56,
        size: 9.6,
        lineHeight: 1.44,
      }),
      bar(LEFT, 93, 14, 1.8, ACCENT),
    ],
  },
  {
    id: 'poem-page',
    category: 'editorial',
    build: (copy) => [
      text(copy('title'), {
        ...centered,
        font: 'EB Garamond',
        style: 'italic',
        baseline: 20,
        size: 14,
        lineHeight: 1.2,
      }),
      rule(29, W - 29, 25, RULE_GREY, 0.3),
      text(copy('stanza'), {
        ...centered,
        font: 'EB Garamond',
        baseline: 35,
        size: 11,
        lineHeight: 1.55,
      }),
      text(copy('folio'), { ...centered, ...mono, color: RULE_GREY, baseline: 96, size: 8 }),
    ],
  },

  // ── Print and write ─────────────────────────────────────────────────────
  {
    id: 'story-page',
    category: 'structured',
    build: () => [
      filledFrame(LEFT, 8.5, COLUMN, 50, '#ffffff', INK, 0.45),
      ...range(4).map((i) => rule(LEFT, RIGHT, 68 + i * 9.2, RULE_GREY, 0.35)),
    ],
  },
  {
    id: 'story-back',
    category: 'structured',
    build: (copy) => [
      text(copy('title'), { ...editorialDisplay, ...centered, baseline: 23, size: 20 }),
      imageCircle(W / 2, 49, 15, IMG.storybookScene, { stroke: INK, strokeWidth: 0.45 }),
      text(copy('about'), { ...mono, ...centered, baseline: 73, size: 8.5 }),
      rule(10, W - 10, 82.5),
      rule(10, W - 10, 91),
    ],
  },
  {
    id: 'checklist',
    category: 'structured',
    build: (copy) => [
      text(copy('title'), { ...editorialDisplay, baseline: 15, size: 14.5 }),
      rule(LEFT, RIGHT, 18, INK, 0.45),
      ...range(8).flatMap((i) => {
        const y = 25 + i * 9.3
        return [frame(LEFT, y - 3.6, 4, 4, INK, 0.35), rule(14.5, RIGHT, y + 0.4, RULE_GREY, 0.3)]
      }),
    ],
  },
  {
    id: 'daily-schedule',
    category: 'structured',
    build: (copy) => [
      text(copy('title'), { ...editorialDisplay, baseline: 14.5, size: 14.5, width: COLUMN / 2 }),
      text(copy('date'), {
        ...mono,
        baseline: 14.5,
        size: 8.5,
        align: 'right',
        x: LEFT + COLUMN / 2,
        width: COLUMN / 2,
      }),
      rule(LEFT, RIGHT, 17.5, INK, 0.45),
      ...(['morning', 'afternoon', 'evening'] as const).flatMap((key, i) => {
        const y = 21 + i * 25
        return [
          filledFrame(LEFT, y, COLUMN, 22, '#ffffff', RULE_GREY, 0.35),
          bar(LEFT + 0.3, y + 0.3, COLUMN - 0.6, 6.2, WARM_TINT),
          text(copy(key), {
            ...mono,
            baseline: y + 4.5,
            size: 7.5,
            style: 'bold',
            x: 10.5,
            width: COLUMN - 5,
          }),
          rule(10.5, W - 10.5, y + 11.5, FAINT_GREY, 0.25),
          rule(10.5, W - 10.5, y + 17.5, FAINT_GREY, 0.25),
        ]
      }),
    ],
  },
  {
    id: 'priorities-notes',
    category: 'structured',
    build: (copy) => [
      text(copy('title'), { ...editorialDisplay, baseline: 14.5, size: 14 }),
      rule(LEFT, RIGHT, 17.5, INK, 0.45),
      ...range(3).flatMap((i) => {
        const y = 25 + i * 10
        return [
          dot(10.6, y - 1.2, 2.4, INK),
          text(String(i + 1), {
            ...centered,
            font: 'IBM Plex Mono',
            style: 'bold',
            color: '#ffffff',
            size: 8,
            lineHeight: 1,
            baseline: y - 1.2 + (0.35 * 8) / PT_PER_MM,
            x: 8.2,
            width: 4.8,
          }),
          rule(15.8, RIGHT, y + 0.5),
        ]
      }),
      text(copy('notes'), { ...mono, baseline: 58, size: 9.5, style: 'bold' }),
      ...range(5).map((i) => rule(LEFT, RIGHT, 65 + i * 7.5, RULE_GREY, 0.28)),
    ],
  },
  {
    id: 'tomorrow-back',
    category: 'structured',
    build: (copy) => [
      text(copy('title'), { ...editorialDisplay, baseline: 15, size: 14 }),
      rule(LEFT, RIGHT, 18, INK, 0.45),
      ...range(6).flatMap((i) => {
        const y = 25 + i * 7.8
        return [
          frame(LEFT, y - 3.3, 3.6, 3.6, INK, 0.32),
          rule(14, RIGHT, y + 0.3, RULE_GREY, 0.28),
        ]
      }),
      filledFrame(LEFT, 73, COLUMN, 22, WARM_TINT, RULE_GREY, 0.38),
      text(copy('later'), {
        ...mono,
        baseline: 78,
        size: 7.5,
        style: 'bold',
        x: 10.5,
        width: COLUMN - 5,
      }),
    ],
  },
  {
    id: 'recipe-card',
    category: 'structured',
    build: (copy) => [
      text(copy('title'), { ...editorialDisplay, baseline: 15.5, size: 15 }),
      text(copy('meta'), { ...mono, baseline: 21.5, size: 7.8 }),
      filledFrame(LEFT, 25, COLUMN, 33, '#ffffff', INK, 0.4),
      text(copy('ingredients'), {
        ...mono,
        style: 'bold',
        baseline: 30.5,
        size: 7.6,
        x: 11,
        width: COLUMN - 6,
      }),
      ...range(4).map((i) => rule(11, W - 11, 36.5 + i * 5.8, RULE_GREY, 0.28)),
      text(copy('steps'), { ...mono, style: 'bold', baseline: 65.5, size: 7.6 }),
      ...range(4).map((i) => rule(LEFT, RIGHT, 72.5 + i * 7.2, RULE_GREY, 0.28)),
    ],
  },
  {
    id: 'step-list',
    category: 'structured',
    backgroundColor: ACCENT,
    build: (copy) => [
      cardText(copy('folio'), { font: 'IBM Plex Mono', color: INK, baseline: 14.5, size: 8 }),
      cardText(copy('title'), {
        ...editorialDisplay,
        color: INK,
        baseline: 27.5,
        size: 18.5,
        lineHeight: 1.08,
      }),
      ...(['a', 'b', 'c'] as const).flatMap((letter, i) => {
        const y = 66 + i * 10.5
        return [
          rule(CARD_TEXT_X, W - CARD_TEXT_X, y - 3.6, INK, 0.35),
          text(letter, {
            font: 'IBM Plex Mono',
            style: 'bold',
            color: INK,
            baseline: y + 2,
            size: 8.5,
            x: CARD_TEXT_X,
            width: 5,
          }),
          text(copy(`step_${letter}`), {
            font: 'Instrument Sans',
            color: INK,
            baseline: y + 2,
            size: 9.2,
            x: CARD_TEXT_X + 6,
            width: CARD_TEXT_W - 6,
          }),
        ]
      }),
    ],
  },

  // ── Paper ───────────────────────────────────────────────────────────────
  { id: 'lined', category: 'paper', build: () => [pattern('lined', 7.5, 13, W - 15, 84)] },
  {
    id: 'dot-grid',
    category: 'paper',
    build: () => [pattern('dot-grid', (W - 55) / 2, 10, 55, 85)],
  },
] as const satisfies readonly PageLayout[]

export type PageLayoutId = (typeof PAGE_LAYOUTS)[number]['id']

export function getPageLayout(id: string): PageLayout | undefined {
  return PAGE_LAYOUTS.find((layout) => layout.id === id)
}

export function buildPageLayoutElements(
  layoutId: PageLayoutId,
  translate: (key: string, params?: Record<string, string | number>) => string,
  params?: Record<string, string | number>
): ZineElementDraft[] {
  return (
    getPageLayout(layoutId)?.build((key) =>
      translate(`editor.layouts.copy.${layoutId}.${key}`, params)
    ) ?? []
  )
}
