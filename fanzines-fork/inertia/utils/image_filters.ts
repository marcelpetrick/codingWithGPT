import { DEFAULT_RISOGRAPH_COLOR, type ImageFilter, type RISOGRAPH_COLORS } from '../types/zine.js'
import { parseHex } from './page_background.js'

const MAX_FILTER_LONG_EDGE = 1600
const MAX_FILTER_CACHE_ENTRIES = 16
const MAX_RISOGRAPH_MASK_ENTRIES = 8
const INK_RGB: readonly [number, number, number] = [11, 10, 9]
const PAPER_RGB: readonly [number, number, number] = [255, 255, 255]
const COS_30 = Math.cos(Math.PI / 6)
const SIN_30 = Math.sin(Math.PI / 6)

export const RISOGRAPH_COLOR_NAMES = {
  '#d22f3c': 'red',
  '#1f57c3': 'blue',
  '#ff6b2b': 'orange',
  '#1b8a5a': 'green',
  '#0b0a09': 'black',
} as const satisfies Record<(typeof RISOGRAPH_COLORS)[number], string>

type RisographMask = { width: number; height: number; ink: Uint8Array; alpha: Uint8Array }

const filteredImageCache = new Map<string, HTMLCanvasElement>()
const risographMaskCache = new Map<string, RisographMask>()

export function resolveRisographColor(hex?: string): string {
  return (hex && parseHex(hex)) || DEFAULT_RISOGRAPH_COLOR
}

const clampByte = (value: number) => (value <= 0 ? 0 : value >= 255 ? 255 : Math.round(value))

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

const luminance = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b

// Pure coordinate hash in [0, 1) so risograph grain stays identical across live canvas and PDF.
function coordinateHash(x: number, y: number): number {
  let h = (Math.imul(x + 1, 374761393) + Math.imul(y + 1, 668265263)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function halftoneDotCoverage(
  x: number,
  y: number,
  darkness: number,
  cellSize: number,
  cosAngle: number,
  sinAngle: number
): number {
  if (darkness <= 0.01) return 0
  if (darkness >= 0.99) return 1

  const rx = x * cosAngle + y * sinAngle
  const ry = -x * sinAngle + y * cosAngle
  const dx = rx - (Math.floor(rx / cellSize) + 0.5) * cellSize
  const dy = ry - (Math.floor(ry / cellSize) + 0.5) * cellSize
  const radius = Math.sqrt(darkness) * cellSize * 0.64
  return 1 - smoothstep(radius - 0.5, radius + 0.5, Math.hypot(dx, dy))
}

function buildRisographMask(
  pixels: Uint8ClampedArray,
  width: number,
  height: number
): RisographMask {
  const pixelCount = width * height
  const ink = new Uint8Array(pixelCount)
  const alpha = new Uint8Array(pixelCount)
  const cellSize = Math.max(4, Math.round(Math.max(width, height) / 115))

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pixelIndex = y * width + x
      const i = pixelIndex * 4
      alpha[pixelIndex] = pixels[i + 3]

      const baseDarkness = 1 - luminance(pixels[i], pixels[i + 1], pixels[i + 2]) / 255
      if (baseDarkness <= 0.01) continue

      const darkness = Math.max(0, Math.min(1, baseDarkness + (coordinateHash(x, y) - 0.5) * 0.1))
      const dot = halftoneDotCoverage(x, y, darkness, cellSize, COS_30, SIN_30)
      const inkTexture = 0.92 + coordinateHash(x + 17, y + 31) * 0.08
      ink[pixelIndex] = clampByte(dot * inkTexture * 255)
    }
  }
  return { width, height, ink, alpha }
}

function tintRisographMask(
  mask: RisographMask,
  output: Uint8ClampedArray,
  risographColor?: string
) {
  const hex = resolveRisographColor(risographColor)
  const [inkR, inkG, inkB] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))
  const [dr, dg, db] = [inkR - PAPER_RGB[0], inkG - PAPER_RGB[1], inkB - PAPER_RGB[2]]
  const { ink, alpha } = mask
  const total = ink.length

  for (let p = 0; p < total; p++) {
    const coverage = ink[p] / 255
    const i = p * 4
    output[i] = Math.round(PAPER_RGB[0] + dr * coverage)
    output[i + 1] = Math.round(PAPER_RGB[1] + dg * coverage)
    output[i + 2] = Math.round(PAPER_RGB[2] + db * coverage)
    output[i + 3] = alpha[p]
  }
}

export function applyImagePixelFilter(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  filter: Exclude<ImageFilter, 'none'>,
  risographColor?: string
) {
  if (width <= 0 || height <= 0 || pixels.length === 0) return

  if (filter === 'bw') {
    for (let i = 0; i < pixels.length; i += 4) {
      pixels[i] =
        pixels[i + 1] =
        pixels[i + 2] =
          clampByte(luminance(pixels[i], pixels[i + 1], pixels[i + 2]))
    }
    return
  }

  if (filter === 'high-contrast') {
    for (let i = 0; i < pixels.length; i += 4) {
      const paper = smoothstep(0.32, 0.64, luminance(pixels[i], pixels[i + 1], pixels[i + 2]) / 255)
      for (let c = 0; c < 3; c++)
        pixels[i + c] = clampByte(INK_RGB[c] + (PAPER_RGB[c] - INK_RGB[c]) * paper)
    }
    return
  }

  if (filter === 'halftone') {
    const cellSize = Math.max(4, Math.round(Math.max(width, height) / 110))
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4
        const darkness = 1 - luminance(pixels[i], pixels[i + 1], pixels[i + 2]) / 255
        const ink = halftoneDotCoverage(x, y, darkness, cellSize, Math.SQRT1_2, Math.SQRT1_2)
        for (let c = 0; c < 3; c++)
          pixels[i + c] = clampByte(PAPER_RGB[c] + (INK_RGB[c] - PAPER_RGB[c]) * ink)
      }
    }
    return
  }

  tintRisographMask(buildRisographMask(pixels, width, height), pixels, risographColor)
}

function touchCacheEntry<T>(cache: Map<string, T>, key: string): T | undefined {
  const value = cache.get(key)
  if (!value) return undefined
  cache.delete(key)
  cache.set(key, value)
  return value
}

function setBoundedCacheEntry<T>(cache: Map<string, T>, key: string, value: T, maxEntries: number) {
  if (cache.has(key)) cache.delete(key)
  else if (cache.size >= maxEntries) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) cache.delete(oldest)
  }
  cache.set(key, value)
}

function deleteCacheByPrefix(prefix: string) {
  for (const key of filteredImageCache.keys()) {
    if (key.startsWith(prefix)) filteredImageCache.delete(key)
  }
}

function computeFilteredDimensions(image: HTMLImageElement) {
  const sourceWidth = image.naturalWidth || image.width
  const sourceHeight = image.naturalHeight || image.height
  if (sourceWidth <= 0 || sourceHeight <= 0) return null
  const scale = Math.min(1, MAX_FILTER_LONG_EDGE / Math.max(sourceWidth, sourceHeight))
  return {
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
  }
}

function renderToCanvas(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void
): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) {
      canvas.width = canvas.height = 0
      return null
    }
    draw(ctx)
    return canvas
  } catch (error) {
    canvas.width = canvas.height = 0
    throw error
  }
}

function getOrCreateRisographMask(image: HTMLImageElement, src: string): RisographMask | null {
  const cached = touchCacheEntry(risographMaskCache, src)
  if (cached) return cached

  const dims = computeFilteredDimensions(image)
  if (!dims) return null

  let mask: RisographMask | null = null
  const canvas = renderToCanvas(dims.width, dims.height, (ctx) => {
    ctx.drawImage(image, 0, 0, dims.width, dims.height)
    mask = buildRisographMask(
      ctx.getImageData(0, 0, dims.width, dims.height).data,
      dims.width,
      dims.height
    )
  })
  if (canvas) canvas.width = canvas.height = 0
  if (mask) setBoundedCacheEntry(risographMaskCache, src, mask, MAX_RISOGRAPH_MASK_ENTRIES)
  return mask
}

export function getFilteredImageSource(
  image: HTMLImageElement,
  src: string,
  filter?: ImageFilter,
  risographColor?: string
): HTMLImageElement | HTMLCanvasElement {
  if (!filter || filter === 'none' || typeof document === 'undefined') return image

  const colorKey = filter === 'risograph' ? resolveRisographColor(risographColor) : ''
  const key = `${src}|${filter}|${colorKey}`
  const cached = touchCacheEntry(filteredImageCache, key)
  if (cached) return cached

  if (filter === 'risograph') {
    const mask = getOrCreateRisographMask(image, src)
    if (!mask) return image
    const canvas = renderToCanvas(mask.width, mask.height, (ctx) => {
      const output = ctx.createImageData(mask.width, mask.height)
      tintRisographMask(mask, output.data, risographColor)
      ctx.putImageData(output, 0, 0)
    })
    if (!canvas) return image
    deleteCacheByPrefix(`${src}|risograph|`)
    setBoundedCacheEntry(filteredImageCache, key, canvas, MAX_FILTER_CACHE_ENTRIES)
    return canvas
  }

  const dims = computeFilteredDimensions(image)
  if (!dims) return image
  const canvas = renderToCanvas(dims.width, dims.height, (ctx) => {
    ctx.drawImage(image, 0, 0, dims.width, dims.height)
    const imageData = ctx.getImageData(0, 0, dims.width, dims.height)
    applyImagePixelFilter(imageData.data, dims.width, dims.height, filter, risographColor)
    ctx.putImageData(imageData, 0, 0)
  })
  if (!canvas) return image

  setBoundedCacheEntry(filteredImageCache, key, canvas, MAX_FILTER_CACHE_ENTRIES)
  return canvas
}

export function forgetFilteredImages(src: string) {
  risographMaskCache.delete(src)
  deleteCacheByPrefix(`${src}|`)
}

export function clearFilteredImages() {
  filteredImageCache.clear()
  risographMaskCache.clear()
}
