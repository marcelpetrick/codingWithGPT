import { inflateSync } from 'node:zlib'
import type { DecodedPngImage } from '#tests/helpers/types'

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const

const CHANNELS_BY_COLOR_TYPE: Record<number, number> = {
  2: 3,
  6: 4,
}

function paethPredictor(left: number, up: number, upLeft: number): number {
  const estimate = left + up - upLeft
  const distLeft = Math.abs(estimate - left)
  const distUp = Math.abs(estimate - up)
  const distUpLeft = Math.abs(estimate - upLeft)

  if (distLeft <= distUp && distLeft <= distUpLeft) return left
  if (distUp <= distUpLeft) return up
  return upLeft
}

export function unfilterPngRows(
  data: Uint8Array,
  width: number,
  height: number,
  channels: number
): Uint8Array {
  const rowBytes = width * channels
  const stride = rowBytes + 1
  if (data.byteLength < height * stride) {
    throw new Error(
      `Inflated PNG data too short: expected at least ${height * stride} bytes, got ${data.byteLength}`
    )
  }

  const pixels = new Uint8Array(height * rowBytes)
  const cursor = { y: 0, x: 0 }

  while (cursor.y < height) {
    const y = cursor.y
    const filter = data[y * stride]
    const rowOffset = y * rowBytes
    cursor.x = 0

    while (cursor.x < rowBytes) {
      const x = cursor.x
      const raw = data[y * stride + 1 + x]
      const left = x >= channels ? pixels[rowOffset + x - channels] : 0
      const up = y > 0 ? pixels[rowOffset - rowBytes + x] : 0
      const upLeft = y > 0 && x >= channels ? pixels[rowOffset - rowBytes + x - channels] : 0

      if (filter === 0) {
        pixels[rowOffset + x] = raw
      } else if (filter === 1) {
        pixels[rowOffset + x] = (raw + left) & 0xff
      } else if (filter === 2) {
        pixels[rowOffset + x] = (raw + up) & 0xff
      } else if (filter === 3) {
        pixels[rowOffset + x] = (raw + ((left + up) >> 1)) & 0xff
      } else if (filter === 4) {
        pixels[rowOffset + x] = (raw + paethPredictor(left, up, upLeft)) & 0xff
      } else {
        throw new Error(`Unsupported PNG predictor filter: ${filter}`)
      }

      cursor.x += 1
    }

    cursor.y += 1
  }

  return pixels
}

export function pixelHexAt(
  pixels: Uint8Array,
  width: number,
  height: number,
  channels: number,
  x: number,
  y: number
): string {
  if (x < 0 || x >= width || y < 0 || y >= height) {
    throw new Error(`Pixel (${x}, ${y}) is out of bounds for ${width}x${height} image`)
  }

  const offset = (y * width + x) * channels
  const r = pixels[offset].toString(16).padStart(2, '0')
  const g = pixels[offset + 1].toString(16).padStart(2, '0')
  const b = pixels[offset + 2].toString(16).padStart(2, '0')

  return `#${r}${g}${b}`
}

function collectIdatChunks(
  bytes: Uint8Array,
  view: DataView,
  offset: number,
  chunks: Uint8Array[]
): Uint8Array[] {
  if (offset + 12 > bytes.byteLength) {
    throw new Error('Truncated PNG chunk before IEND')
  }

  const length = view.getUint32(offset, false)
  const chunkEnd = offset + 8 + length
  if (chunkEnd + 4 > bytes.byteLength) {
    throw new Error(`Truncated PNG chunk payload at offset ${offset}`)
  }

  const tag = String.fromCharCode(
    bytes[offset + 4],
    bytes[offset + 5],
    bytes[offset + 6],
    bytes[offset + 7]
  )

  if (tag === 'IDAT') {
    chunks.push(bytes.subarray(offset + 8, chunkEnd))
  }

  if (tag === 'IEND') {
    return chunks
  }

  return collectIdatChunks(bytes, view, chunkEnd + 4, chunks)
}

export function decodePngPixels(bytes: Uint8Array): DecodedPngImage {
  const hasSignature =
    bytes.byteLength >= 33 && PNG_SIGNATURE.every((byte, index) => bytes[index] === byte)
  if (!hasSignature) {
    throw new Error('Data does not have a valid PNG signature')
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const ihdrLength = view.getUint32(8, false)
  const ihdrTag = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15])
  if (ihdrTag !== 'IHDR' || ihdrLength !== 13) {
    throw new Error(`Missing or invalid IHDR chunk (got ${ihdrTag} length ${ihdrLength})`)
  }

  const width = view.getUint32(16, false)
  const height = view.getUint32(20, false)
  const bitDepth = bytes[24]
  const colorType = bytes[25]
  const interlace = bytes[28]

  if (bitDepth !== 8) {
    throw new Error(`Unsupported PNG bit depth: ${bitDepth}`)
  }

  if (interlace !== 0) {
    throw new Error(`Unsupported interlaced PNG: ${interlace}`)
  }

  const channels = CHANNELS_BY_COLOR_TYPE[colorType]
  if (!channels) {
    throw new Error(`Unsupported PNG color type: ${colorType}`)
  }

  const idatChunks = collectIdatChunks(bytes, view, 8 + 12 + ihdrLength, [])
  if (idatChunks.length === 0) {
    throw new Error('PNG contains no IDAT chunks')
  }

  const inflated = inflateSync(Buffer.concat(idatChunks))
  const pixels = unfilterPngRows(inflated, width, height, channels)

  return { width, height, channels, pixels }
}
