import { jsPDF } from 'jspdf'
import { PAGE_IDS, type PageId, type ZineState } from '../types/zine.js'
import { ensureZineFontsLoaded } from './zine_fonts.js'
import {
  A4_H_MM,
  A4_W_MM,
  DIGITAL_PDF_FILENAMES,
  EXPORT_PIXEL_RATIO,
  PANEL_H_MM,
  PANEL_W_MM,
  PRINT_PDF_FILENAME,
  PX_PER_MM,
  READING_SPREADS,
  SAFE_MARGIN_MM,
  getPageElements,
  type DigitalPdfLayout,
} from './zine_layout.js'

export const DIGITAL_PAGE_W_MM = PANEL_W_MM * 2
export const DIGITAL_PAGE_H_MM = PANEL_H_MM * 2
const DIGITAL_EXPORT_PIXEL_RATIO = 2

export type DigitalPdfPageSpec = {
  pageIds: readonly PageId[]
  widthMm: number
  heightMm: number
  orientation: 'portrait' | 'landscape'
}

export function getDigitalPdfPageSpecs(layout: DigitalPdfLayout): DigitalPdfPageSpec[] {
  if (layout === 'pages') {
    return PAGE_IDS.map((pageId) => ({
      pageIds: [pageId],
      widthMm: DIGITAL_PAGE_W_MM,
      heightMm: DIGITAL_PAGE_H_MM,
      orientation: 'portrait',
    }))
  }

  return READING_SPREADS.map(([left, right]) => {
    const pageIds = [left, right].filter((pageId): pageId is PageId => pageId !== null)
    const isSpread = pageIds.length === 2
    return {
      pageIds,
      widthMm: isSpread ? DIGITAL_PAGE_W_MM * 2 : DIGITAL_PAGE_W_MM,
      heightMm: DIGITAL_PAGE_H_MM,
      orientation: isSpread ? 'landscape' : 'portrait',
    }
  })
}

type PdfSheetPlacement = { x: number; y: number; width: number; height: number; scale: number }

function getPdfSheetPlacement(useSafeMargins: boolean): PdfSheetPlacement {
  if (!useSafeMargins) return { x: 0, y: 0, width: A4_W_MM, height: A4_H_MM, scale: 1 }

  const scale = Math.min(
    (A4_W_MM - SAFE_MARGIN_MM * 2) / A4_W_MM,
    (A4_H_MM - SAFE_MARGIN_MM * 2) / A4_H_MM
  )
  const width = A4_W_MM * scale
  const height = A4_H_MM * scale
  return { x: (A4_W_MM - width) / 2, y: (A4_H_MM - height) / 2, width, height, scale }
}

function drawPdfGuides(pdf: jsPDF, placement: PdfSheetPlacement) {
  const pw = PANEL_W_MM
  const ph = PANEL_H_MM
  const x = (value: number) => placement.x + value * placement.scale
  const y = (value: number) => placement.y + value * placement.scale

  pdf.setLineWidth(0.2)
  pdf.setDrawColor(120, 120, 120)
  pdf.setLineDashPattern([1.5, 1.5], 0)
  for (const col of [1, 2, 3]) pdf.line(x(pw * col), y(0), x(pw * col), y(A4_H_MM))
  pdf.line(x(0), y(ph), x(pw), y(ph))
  pdf.line(x(pw * 3), y(ph), x(A4_W_MM), y(ph))

  pdf.setLineDashPattern([], 0)
  pdf.setLineWidth(0.35)
  pdf.setDrawColor(163, 54, 43)
  pdf.line(x(pw), y(ph), x(pw * 3), y(ph))
}

export type ExportPdfOptions = { filename?: string }
export type ExportDigitalPdfOptions = { layout?: DigitalPdfLayout; filename?: string }

export async function exportZinePdf(state: ZineState, options: ExportPdfOptions = {}) {
  if (typeof window === 'undefined') return

  const { renderSheetCanvas } = await import('./render_sheet.js')
  const canvas = await renderSheetCanvas(state, {
    pxPerMm: PX_PER_MM,
    pixelRatio: EXPORT_PIXEL_RATIO,
  })
  if (!canvas) return

  const placement = getPdfSheetPlacement(state.exportSafeMargins !== false)
  let pdf: jsPDF
  try {
    pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
    pdf.addImage(canvas, 'PNG', placement.x, placement.y, placement.width, placement.height)
  } finally {
    canvas.width = canvas.height = 0
  }

  if (state.exportGuides) drawPdfGuides(pdf, placement)
  pdf.save(options.filename ?? PRINT_PDF_FILENAME)
}

export async function exportDigitalZinePdf(
  state: ZineState,
  options: ExportDigitalPdfOptions = {}
) {
  if (typeof window === 'undefined') return

  const layout = options.layout ?? 'pages'
  const specs = getDigitalPdfPageSpecs(layout)
  if (specs.length === 0) return

  await ensureZineFontsLoaded(
    PAGE_IDS.flatMap((pageId) => getPageElements(state, pageId)),
    { fonts: state.fonts }
  )
  const { renderPageCanvas } = await import('./render_page.js')
  const renderWidthPx = Math.round(DIGITAL_PAGE_W_MM * PX_PER_MM)
  const [firstSpec] = specs
  const pdf = new jsPDF({
    orientation: firstSpec.orientation,
    unit: 'mm',
    format: [firstSpec.widthMm, firstSpec.heightMm],
    compress: true,
  })

  for (const [specIndex, spec] of specs.entries()) {
    if (specIndex > 0) pdf.addPage([spec.widthMm, spec.heightMm], spec.orientation)

    for (const [pageIndex, pageId] of spec.pageIds.entries()) {
      const canvas = await renderPageCanvas(getPageElements(state, pageId), {
        width: renderWidthPx,
        pixelRatio: DIGITAL_EXPORT_PIXEL_RATIO,
        fonts: state.fonts,
        pageStyle: state.pageStyles[pageId],
      })
      if (!canvas) return
      try {
        pdf.addImage(
          canvas,
          'PNG',
          pageIndex * DIGITAL_PAGE_W_MM,
          0,
          DIGITAL_PAGE_W_MM,
          DIGITAL_PAGE_H_MM
        )
      } finally {
        canvas.width = canvas.height = 0
      }
    }
  }

  pdf.save(options.filename ?? DIGITAL_PDF_FILENAMES[layout])
}
