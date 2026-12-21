import { PAGE_IDS, type PageId, type ZineState } from '../types/zine.js'
import { ensureZineFontsLoaded } from './zine_fonts.js'
import { canvasToBytes } from './canvas_bytes.js'
import { triggerBlobDownload } from './download.js'
import { createZipArchive, type ZipEntry } from './zip.js'
import {
  PAGE_H,
  PAGE_W,
  READING_SPREADS,
  SOCIAL_CAROUSEL_FILENAME,
  getPageElements,
  type SocialCarouselAspect,
  type SocialCarouselBackdrop,
} from './zine_layout.js'

export const SOCIAL_CAROUSEL_BACKDROPS: Record<SocialCarouselBackdrop, string> = {
  studio: '#100e0d',
  paper: '#ede7da',
  white: '#ffffff',
}

export const SOCIAL_COVER_EDGE_WIDTH = 14

export type SocialBookAppearance = {
  shadowColor: string
  shadowBlur: number
  shadowOffsetY: number
  borderColor: string
}

export const SOCIAL_BOOK_APPEARANCES: Record<SocialCarouselBackdrop, SocialBookAppearance> = {
  studio: {
    shadowColor: 'rgba(0, 0, 0, 0.65)',
    shadowBlur: 48,
    shadowOffsetY: 20,
    borderColor: 'rgba(255, 255, 255, 0.10)',
  },
  paper: {
    shadowColor: 'rgba(11, 10, 9, 0.22)',
    shadowBlur: 38,
    shadowOffsetY: 16,
    borderColor: 'rgba(11, 10, 9, 0.08)',
  },
  white: {
    shadowColor: 'rgba(11, 10, 9, 0.16)',
    shadowBlur: 38,
    shadowOffsetY: 16,
    borderColor: 'rgba(11, 10, 9, 0.08)',
  },
}

export const getSocialSpineWidth = (pageWidth: number): number =>
  Math.max(24, Math.round(pageWidth * 0.075))

const SLIDE_PADDING_RATIO = 0.085
const SLIDE_RENDER_PIXEL_RATIO = 2
const SLIDE_FILENAMES = [
  '01-cover.png',
  '02-spread-1-2.png',
  '03-spread-3-4.png',
  '04-spread-5-6.png',
  '05-back-cover.png',
] as const

export type SocialSlideSize = { width: number; height: number }

export type SocialSlideSpec = {
  filename: string
  pageIds: readonly PageId[]
  width: number
  height: number
  pageWidth: number
  pageHeight: number
  x: number
  y: number
}

export type ExportSocialCarouselOptions = {
  aspect?: SocialCarouselAspect
  backdrop?: SocialCarouselBackdrop
  filename?: string
}

const SLIDE_SIZES: Record<SocialCarouselAspect, SocialSlideSize> = {
  '1:1': { width: 1080, height: 1080 },
  '9:16': { width: 1080, height: 1920 },
  '4:5': { width: 1080, height: 1350 },
}

export const getSocialSlideSize = (aspect: SocialCarouselAspect): SocialSlideSize =>
  SLIDE_SIZES[aspect]

export function getSocialCarouselSlides(aspect: SocialCarouselAspect): SocialSlideSpec[] {
  const { width, height } = getSocialSlideSize(aspect)
  const panelRatio = PAGE_W / PAGE_H
  const availableWidth = width * (1 - SLIDE_PADDING_RATIO * 2)
  const availableHeight = height * (1 - SLIDE_PADDING_RATIO * 2)

  return READING_SPREADS.map(([left, right], index) => {
    const pageIds = [left, right].filter((pageId): pageId is PageId => pageId !== null)
    const footprintRatio = pageIds.length * panelRatio
    const pageHeight =
      availableWidth / availableHeight > footprintRatio
        ? availableHeight
        : availableWidth / footprintRatio
    const pageWidth = pageHeight * panelRatio

    return {
      filename: SLIDE_FILENAMES[index],
      pageIds,
      width,
      height,
      pageWidth,
      pageHeight,
      x: (width - pageWidth * pageIds.length) / 2,
      y: (height - pageHeight) / 2,
    }
  })
}

function drawSpineShading(
  ctx: CanvasRenderingContext2D,
  spec: SocialSlideSpec,
  backdrop: SocialCarouselBackdrop
) {
  const totalWidth = spec.pageWidth * spec.pageIds.length
  const fillGradient = (x: number, width: number, stops: ReadonlyArray<[number, number]>) => {
    const gradient = ctx.createLinearGradient(x, 0, x + width, 0)
    for (const [offset, alpha] of stops) gradient.addColorStop(offset, `rgba(11, 10, 9, ${alpha})`)
    ctx.fillStyle = gradient
    ctx.fillRect(x, spec.y, width, spec.pageHeight)
  }

  if (spec.pageIds.length === 2) {
    const spineWidth = getSocialSpineWidth(spec.pageWidth)
    fillGradient(spec.x + spec.pageWidth - spineWidth / 2, spineWidth, [
      [0, 0],
      [0.34, 0.08],
      [0.49, 0.22],
      [0.5, 0.3],
      [0.54, 0.12],
      [0.68, 0.05],
      [1, 0],
    ])
  } else if (spec.pageIds[0] === 'front-cover') {
    fillGradient(spec.x, SOCIAL_COVER_EDGE_WIDTH, [
      [0, 0.18],
      [1, 0],
    ])
  } else if (spec.pageIds[0] === 'back-cover') {
    fillGradient(spec.x + totalWidth - SOCIAL_COVER_EDGE_WIDTH, SOCIAL_COVER_EDGE_WIDTH, [
      [0, 0],
      [1, 0.18],
    ])
  }

  ctx.save()
  ctx.strokeStyle = SOCIAL_BOOK_APPEARANCES[backdrop].borderColor
  ctx.lineWidth = 1
  ctx.strokeRect(spec.x + 0.5, spec.y + 0.5, totalWidth - 1, spec.pageHeight - 1)
  ctx.restore()
}

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const bytes = await canvasToBytes(canvas, 'image/png')
  if (!bytes) throw new Error('Failed to encode carousel slide as PNG')
  return bytes
}

export async function exportSocialCarouselZip(
  state: ZineState,
  options: ExportSocialCarouselOptions = {}
) {
  if (typeof window === 'undefined') return

  const aspect = options.aspect ?? '4:5'
  const backdrop = options.backdrop ?? 'studio'
  const specs = getSocialCarouselSlides(aspect)
  if (specs.length === 0) return

  await ensureZineFontsLoaded(
    PAGE_IDS.flatMap((pageId) => getPageElements(state, pageId)),
    { fonts: state.fonts }
  )
  const { renderPageCanvas } = await import('./render_page.js')
  const entries: ZipEntry[] = []

  const { width, height } = getSocialSlideSize(aspect)
  const slideCanvas = document.createElement('canvas')
  slideCanvas.width = width
  slideCanvas.height = height

  try {
    const ctx = slideCanvas.getContext('2d')
    if (!ctx) throw new Error('Could not acquire 2D canvas context for social carousel export')
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'

    const appearance = SOCIAL_BOOK_APPEARANCES[backdrop]
    for (const spec of specs) {
      ctx.clearRect(0, 0, spec.width, spec.height)
      ctx.fillStyle = SOCIAL_CAROUSEL_BACKDROPS[backdrop]
      ctx.fillRect(0, 0, spec.width, spec.height)

      ctx.save()
      ctx.shadowColor = appearance.shadowColor
      ctx.shadowBlur = appearance.shadowBlur
      ctx.shadowOffsetX = 0
      ctx.shadowOffsetY = appearance.shadowOffsetY
      ctx.fillStyle = SOCIAL_CAROUSEL_BACKDROPS[backdrop]
      ctx.fillRect(spec.x, spec.y, spec.pageWidth * spec.pageIds.length, spec.pageHeight)
      ctx.restore()

      for (const [pageIndex, pageId] of spec.pageIds.entries()) {
        const pageCanvas = await renderPageCanvas(getPageElements(state, pageId), {
          width: spec.pageWidth,
          pixelRatio: SLIDE_RENDER_PIXEL_RATIO,
          fonts: state.fonts,
          pageStyle: state.pageStyles[pageId],
        })
        if (!pageCanvas) return
        try {
          ctx.drawImage(
            pageCanvas,
            spec.x + pageIndex * spec.pageWidth,
            spec.y,
            spec.pageWidth,
            spec.pageHeight
          )
        } finally {
          pageCanvas.width = pageCanvas.height = 0
        }
      }

      drawSpineShading(ctx, spec, backdrop)
      entries.push({ name: spec.filename, data: await canvasToPngBytes(slideCanvas) })
    }
  } finally {
    slideCanvas.width = slideCanvas.height = 0
  }

  triggerBlobDownload(
    new Blob([createZipArchive(entries)], { type: 'application/zip' }),
    options.filename ?? SOCIAL_CAROUSEL_FILENAME
  )
}
