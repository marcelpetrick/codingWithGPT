import { readFileSync } from 'node:fs'
import { crc32 } from 'node:zlib'
import { parseZipArchive, type ZipArchiveEntry } from '../../inertia/tests/zip_parser.js'
import { decodePngPixels, pixelHexAt } from '#tests/helpers/png_decode'
import type { ZipPngArchiveInfo, ZipPngEntryInfo } from '#tests/helpers/types'

export { parseZipArchive }

export const SOCIAL_CAROUSEL_BACKDROP_HEX = {
  studio: '#100e0d',
  paper: '#ede7da',
} as const

const PANEL_ASPECT_RATIO = 148.5 / 210
const SLIDE_PADDING_RATIO = 0.085
const SLIDE_PAGE_COUNTS = [1, 2, 2, 2, 1] as const

export function getCarouselSlidePageCenters(
  aspect: '4:5' | '1:1' | '9:16'
): ReadonlyArray<ReadonlyArray<{ x: number; y: number }>> {
  const width = 1080
  const height = aspect === '1:1' ? 1080 : aspect === '9:16' ? 1920 : 1350
  const availableWidth = width * (1 - SLIDE_PADDING_RATIO * 2)
  const availableHeight = height * (1 - SLIDE_PADDING_RATIO * 2)

  return SLIDE_PAGE_COUNTS.map((count) => {
    const footprintRatio = count * PANEL_ASPECT_RATIO
    const isHeightLimited = availableWidth / availableHeight > footprintRatio
    const pageHeight = isHeightLimited ? availableHeight : availableWidth / footprintRatio
    const pageWidth = pageHeight * PANEL_ASPECT_RATIO
    const startX = (width - pageWidth * count) / 2
    const centerY = Math.round(height / 2)

    return Array.from({ length: count }, (_, pageIndex) => ({
      x: Math.round(startX + (pageIndex + 0.5) * pageWidth),
      y: centerY,
    }))
  })
}

function inspectPngEntry(entry: ZipArchiveEntry): ZipPngEntryInfo {
  const data = entry.data
  const { width, height, channels, pixels } = decodePngPixels(data)
  const crcValid = crc32(data) === entry.crc32

  return {
    name: entry.name,
    width,
    height,
    size: data.byteLength,
    crcValid,
    samplePixel: (x: number, y: number) => pixelHexAt(pixels, width, height, channels, x, y),
  }
}

export function inspectZipPngArchive(filePath: string): ZipPngArchiveInfo {
  const buffer = readFileSync(filePath)
  const rawEntries = parseZipArchive(
    new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)
  )
  const entries = rawEntries.map((entry) => inspectPngEntry(entry))

  return {
    entryCount: entries.length,
    entries,
  }
}
