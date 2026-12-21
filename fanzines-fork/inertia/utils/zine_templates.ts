import {
  DEFAULT_PAGE_STYLE,
  PAGE_IDS,
  type PageId,
  type PageStyle,
  type ZineElement,
  type ZineState,
} from '../types/zine.js'
import type { PageLayoutId } from './page_layouts.js'
import { DEFAULT_TEXT_FONT } from './zine_fonts.js'
import { PAGE_H, PAGE_W, SAFE_MARGIN, mapPages } from './zine_layout.js'

export type ZineTemplate = {
  id: string
  pageStyle: PageStyle
  pageStyles?: Partial<Record<PageId, PageStyle>>
  pages: Record<PageId, PageLayoutId>
}

const pagePlan = (
  layouts: readonly [
    PageLayoutId,
    PageLayoutId,
    PageLayoutId,
    PageLayoutId,
    PageLayoutId,
    PageLayoutId,
    PageLayoutId,
    PageLayoutId,
  ]
): Record<PageId, PageLayoutId> =>
  Object.fromEntries(PAGE_IDS.map((pageId, index) => [pageId, layouts[index]])) as Record<
    PageId,
    PageLayoutId
  >

export const ZINE_TEMPLATES = [
  {
    id: 'photo-zine',
    pageStyle: { backgroundColor: '#ffffff', texture: 'paper-grain' },
    pageStyles: { 'back-cover': { backgroundColor: '#1d3f36', texture: 'paper-grain' } },
    pages: pagePlan([
      'cover-photo',
      'photo-caption',
      'photo-pair',
      'photo-circle',
      'pull-quote',
      'photo-pair',
      'photo-caption',
      'colophon-dark',
    ]),
  },
  {
    id: 'pocket-planner',
    pageStyle: { backgroundColor: '#ffffff', texture: 'none' },
    pageStyles: { 'front-cover': { backgroundColor: '#f4f0e8', texture: 'paper-grain' } },
    pages: pagePlan([
      'cover-planner',
      'daily-schedule',
      'priorities-notes',
      'checklist',
      'lined',
      'dot-grid',
      'checklist',
      'tomorrow-back',
    ]),
  },
  {
    id: 'kids-zine',
    pageStyle: { backgroundColor: '#f4f0e8', texture: 'paper-grain' },
    pages: pagePlan([
      'cover-framed',
      'story-page',
      'story-page',
      'story-page',
      'story-page',
      'story-page',
      'story-page',
      'story-back',
    ]),
  },
  {
    id: 'mini-comic',
    pageStyle: { backgroundColor: '#ebe5d8', texture: 'newsprint' },
    pages: pagePlan([
      'cover-comic',
      'comic-4-panel',
      'comic-3-strip',
      'comic-6-panel',
      'comic-4-panel',
      'comic-3-strip',
      'comic-4-panel',
      'colophon',
    ]),
  },
  {
    id: 'poetry-essay',
    pageStyle: { backgroundColor: '#f4f0e8', texture: 'paper-grain' },
    pages: pagePlan([
      'cover-poetry',
      'poem-page',
      'title-body',
      'pull-quote',
      'poem-page',
      'two-part',
      'poem-page',
      'colophon',
    ]),
  },
  {
    id: 'collage-punk',
    pageStyle: { backgroundColor: '#dfcfb8', texture: 'kraft' },
    pages: pagePlan([
      'cover-punk',
      'collage-mix',
      'two-part',
      'collage-mix',
      'pull-quote',
      'collage-mix',
      'dot-grid',
      'colophon',
    ]),
  },
  {
    id: 'recipe-zine',
    pageStyle: { backgroundColor: '#f4f0e8', texture: 'paper-grain' },
    pageStyles: {
      'front-cover': { backgroundColor: '#d25a36', texture: 'paper-grain' },
      'p5': { backgroundColor: '#d25a36', texture: 'paper-grain' },
      'back-cover': { backgroundColor: '#1d3f36', texture: 'paper-grain' },
    },
    pages: pagePlan([
      'cover-recipe',
      'recipe-photo',
      'recipe-card',
      'recipe-photo',
      'recipe-card',
      'step-list',
      'lined',
      'colophon-dark',
    ]),
  },
  {
    id: 'manifesto',
    pageStyle: { backgroundColor: '#ffffff', texture: 'newsprint' },
    pageStyles: {
      'front-cover': { backgroundColor: '#141210', texture: 'newsprint' },
      'p3': { backgroundColor: '#141210', texture: 'newsprint' },
      'back-cover': { backgroundColor: '#1d3f36', texture: 'newsprint' },
    },
    pages: pagePlan([
      'cover-manifesto',
      'numbered-point',
      'photo-circle',
      'statement-dark',
      'numbered-point',
      'two-part',
      'pull-quote',
      'colophon-dark',
    ]),
  },
  {
    id: 'field-notebook',
    pageStyle: { backgroundColor: '#f4f0e8', texture: 'paper-grain' },
    pageStyles: { 'back-cover': { backgroundColor: '#1d3f36', texture: 'paper-grain' } },
    pages: pagePlan([
      'cover-herbarium',
      'specimen-plate',
      'field-spread',
      'specimen-plate',
      'title-body',
      'field-spread',
      'dot-grid',
      'colophon-dark',
    ]),
  },
] as const satisfies readonly ZineTemplate[]

export type ZineTemplateId = (typeof ZINE_TEMPLATES)[number]['id']

export function getZineTemplate(id: string): (typeof ZINE_TEMPLATES)[number] | undefined {
  return ZINE_TEMPLATES.find((template) => template.id === id)
}

export function getTemplatePageStyles(template: ZineTemplate): Record<PageId, PageStyle> {
  return mapPages((pageId) => ({ ...(template.pageStyles?.[pageId] ?? template.pageStyle) }))
}

export type BlankTemplateOptions = {
  labels: Record<PageId, string>
  topHint: string
}

// Builds a printable blank 8-panel A4 folding guide state that passes straight
// into `exportZinePdf` so imposition, 180° top-row rotation, safe margins, and
// cut/fold guides stay guaranteed in sync with the editor.
export function createBlankTemplateState(options: BlankTemplateOptions): ZineState {
  const elements: Record<string, ZineElement> = {}
  const innerWidth = PAGE_W - SAFE_MARGIN * 2
  const innerHeight = PAGE_H - SAFE_MARGIN * 2
  const baseText = {
    type: 'text' as const,
    x: SAFE_MARGIN,
    width: innerWidth,
    rotation: 0,
    opacity: 1,
    fontFamily: DEFAULT_TEXT_FONT,
    align: 'center' as const,
    lineHeight: 1.2,
  }

  const pageElementIds = mapPages((pageId) => {
    const frameId = `blank-frame-${pageId}`
    const hintId = `blank-hint-${pageId}`
    const labelId = `blank-label-${pageId}`
    elements[frameId] = {
      id: frameId,
      type: 'rect',
      pageId,
      x: SAFE_MARGIN,
      y: SAFE_MARGIN,
      width: innerWidth,
      height: innerHeight,
      rotation: 0,
      opacity: 1,
      fill: 'transparent',
      stroke: '#d6d0c4',
      strokeWidth: 4,
    }
    elements[hintId] = {
      ...baseText,
      id: hintId,
      pageId,
      text: options.topHint,
      y: SAFE_MARGIN + 32,
      height: 60,
      fontSize: 34,
      fontStyle: 'normal',
      fill: '#9a9388',
    }
    elements[labelId] = {
      ...baseText,
      id: labelId,
      pageId,
      text: options.labels[pageId],
      y: Math.round(PAGE_H / 2 - 44),
      height: 110,
      fontSize: 64,
      fontStyle: 'bold',
      fill: '#8a8378',
    }
    return [frameId, hintId, labelId]
  })

  return {
    selectedPageId: 'front-cover',
    selectedElementId: null,
    elements,
    pageElementIds,
    pageStyles: mapPages(() => ({ ...DEFAULT_PAGE_STYLE })),
    previewGuides: true,
    exportGuides: true,
    exportSafeMargins: true,
  }
}
