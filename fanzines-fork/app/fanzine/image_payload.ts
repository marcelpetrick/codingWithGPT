// flow-allow cryptography.md: the .fanzine container specification requires SHA-256 hex digests for content-addressed asset://<sha256> identifiers
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import InvalidZinePayloadException from '#exceptions/invalid_zine_payload_exception'
import {
  ALLOWED_ASSET_MIME_TYPES,
  ALLOWED_COVER_MIME_TYPES,
  ALLOWED_OG_MIME_TYPES,
  MAX_COVER_BYTES,
  MAX_COVER_EDGE_PX,
  MAX_IMAGE_EDGE_PX,
  MAX_IMAGE_PIXELS,
  MAX_OG_IMAGE_BYTES,
  MAX_SINGLE_ASSET_BYTES,
  type AllowedAssetMimeType,
} from '#values/zine_limits'
import { ASSET_MIME_TO_EXT, ImageMimeSniffer } from '../../shared/fanzine/image_mime.js'

const PNG_METADATA_CHUNKS = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt'])
const WEBP_METADATA_CHUNKS = new Set(['EXIF', 'XMP '])
const MAX_AVIF_BOX_DEPTH = 16

export default class ImagePayload {
  readonly #bytes: Uint8Array
  readonly #mimeType: AllowedAssetMimeType
  readonly #dimensions: { width: number; height: number } | null
  #sha256: string | null = null

  private constructor(
    bytes: Uint8Array,
    mimeType: AllowedAssetMimeType,
    dimensions: { width: number; height: number } | null
  ) {
    this.#bytes = bytes
    this.#mimeType = mimeType
    this.#dimensions = dimensions
  }

  static async fromCoverFile(tmpPath: string): Promise<ImagePayload> {
    return ImagePayload.fromBytes(await readFile(tmpPath), {
      maxBytes: MAX_COVER_BYTES,
      allowedMimeTypes: ALLOWED_COVER_MIME_TYPES,
      maxEdgePx: MAX_COVER_EDGE_PX,
    }).stripMetadata()
  }

  static async fromOgFile(tmpPath: string): Promise<ImagePayload> {
    return ImagePayload.fromBytes(await readFile(tmpPath), {
      maxBytes: MAX_OG_IMAGE_BYTES,
      allowedMimeTypes: ALLOWED_OG_MIME_TYPES,
      maxEdgePx: MAX_COVER_EDGE_PX,
    }).stripMetadata()
  }

  static async fromAssetFile(tmpPath: string): Promise<ImagePayload> {
    return ImagePayload.fromBytes(await readFile(tmpPath), {
      maxBytes: MAX_SINGLE_ASSET_BYTES,
    }).stripMetadata()
  }

  static fromBytes(
    rawBytes: Uint8Array,
    options: {
      maxBytes?: number
      allowedMimeTypes?: readonly string[]
      maxEdgePx?: number
    } = {}
  ): ImagePayload {
    const maxBytes = options.maxBytes ?? MAX_SINGLE_ASSET_BYTES
    const allowedMimeTypes = options.allowedMimeTypes ?? ALLOWED_ASSET_MIME_TYPES
    const maxEdgePx = options.maxEdgePx ?? MAX_IMAGE_EDGE_PX

    if (rawBytes.byteLength === 0 || rawBytes.byteLength > maxBytes) {
      throw new InvalidZinePayloadException('Image exceeds the allowed size limit or is empty')
    }

    const mimeType = ImageMimeSniffer.detect(rawBytes)
    if (!mimeType || !allowedMimeTypes.includes(mimeType)) {
      throw new InvalidZinePayloadException('Unsupported or invalid raster image format')
    }

    const dimensions = ImagePayload.#readDimensions(rawBytes, mimeType)
    if (
      !dimensions ||
      dimensions.width <= 0 ||
      dimensions.height <= 0 ||
      dimensions.width > maxEdgePx ||
      dimensions.height > maxEdgePx ||
      dimensions.width * dimensions.height > MAX_IMAGE_PIXELS
    ) {
      throw new InvalidZinePayloadException(
        dimensions ? 'Image dimensions exceed safe limits' : 'Could not verify image dimensions'
      )
    }

    return new ImagePayload(rawBytes, mimeType, dimensions)
  }

  stripMetadata(): ImagePayload {
    const cleaned =
      this.#mimeType === 'image/jpeg'
        ? ImagePayload.#stripJpegMetadata(this.#bytes)
        : this.#mimeType === 'image/png'
          ? ImagePayload.#stripPngMetadata(this.#bytes)
          : this.#mimeType === 'image/webp'
            ? ImagePayload.#stripWebpMetadata(this.#bytes)
            : this.#bytes

    return cleaned === this.#bytes
      ? this
      : new ImagePayload(cleaned, this.#mimeType, this.#dimensions)
  }

  static digest(bytes: Uint8Array) {
    return createHash('sha256').update(bytes).digest('hex')
  }

  sha256(): string {
    return (this.#sha256 ??= ImagePayload.digest(this.#bytes))
  }

  mimeType(): AllowedAssetMimeType {
    return this.#mimeType
  }

  extension(): string {
    return ASSET_MIME_TO_EXT[this.#mimeType]
  }

  bytes(): Uint8Array {
    return this.#bytes
  }

  byteLength(): number {
    return this.#bytes.byteLength
  }

  dimensions(): { width: number; height: number } | null {
    return this.#dimensions
  }

  static #readAscii(bytes: Uint8Array, start: number, length: number): string {
    const end = Math.min(bytes.byteLength, start + length)
    return Buffer.from(bytes.buffer, bytes.byteOffset + start, Math.max(0, end - start)).toString(
      'latin1'
    )
  }

  static #readDimensions(
    bytes: Uint8Array,
    mimeType: AllowedAssetMimeType
  ): { width: number; height: number } | null {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

    if (mimeType === 'image/png' && bytes.byteLength >= 24) {
      if (ImagePayload.#readAscii(bytes, 12, 4) !== 'IHDR') return null
      return { width: view.getUint32(16, false), height: view.getUint32(20, false) }
    }

    if (mimeType === 'image/gif' && bytes.byteLength >= 10) {
      return { width: view.getUint16(6, true), height: view.getUint16(8, true) }
    }

    if (mimeType === 'image/jpeg') {
      let offset = 2
      while (offset + 4 <= bytes.byteLength) {
        if (bytes[offset] !== 0xff) {
          offset += 1
          continue
        }
        while (offset < bytes.byteLength && bytes[offset] === 0xff) offset += 1
        if (offset >= bytes.byteLength) break
        const marker = bytes[offset++]

        if (marker === 0xd9 || marker === 0xda) break
        if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue
        if (offset + 2 > bytes.byteLength) break

        const segmentLength = view.getUint16(offset, false)
        if (segmentLength < 2 || offset + segmentLength > bytes.byteLength) break

        const isSof =
          marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
        if (isSof && segmentLength >= 7) {
          return {
            height: view.getUint16(offset + 3, false),
            width: view.getUint16(offset + 5, false),
          }
        }
        offset += segmentLength
      }
      return null
    }

    if (mimeType === 'image/webp' && bytes.byteLength >= 25) {
      const chunk = ImagePayload.#readAscii(bytes, 12, 4)
      if (chunk === 'VP8X' && bytes.byteLength >= 30) {
        return {
          width: 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16)),
          height: 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16)),
        }
      }
      if (chunk === 'VP8 ' && bytes.byteLength >= 30) {
        return {
          width: view.getUint16(26, true) & 0x3fff,
          height: view.getUint16(28, true) & 0x3fff,
        }
      }
      if (chunk === 'VP8L') {
        const bits = view.getUint32(21, true)
        return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }
      }
    }

    return mimeType === 'image/avif' ? ImagePayload.#readAvifDimensions(bytes, view) : null
  }

  static #readAvifDimensions(
    bytes: Uint8Array,
    view: DataView
  ): { width: number; height: number } | null {
    const merge = (
      best: { width: number; height: number } | null,
      next: { width: number; height: number }
    ): { width: number; height: number } =>
      best
        ? { width: Math.max(best.width, next.width), height: Math.max(best.height, next.height) }
        : next

    const findMaxIspe = (
      start: number,
      end: number,
      depth = 0
    ): { width: number; height: number } | null => {
      if (depth > MAX_AVIF_BOX_DEPTH) return null
      let best: { width: number; height: number } | null = null
      let offset = start

      while (offset + 8 <= end) {
        let boxSize = view.getUint32(offset, false)
        const boxType = ImagePayload.#readAscii(bytes, offset + 4, 4)
        let headerSize = 8

        if (boxSize === 1) {
          if (offset + 16 > end) break
          boxSize =
            view.getUint32(offset + 8, false) * 0x100000000 + view.getUint32(offset + 12, false)
          headerSize = 16
        } else if (boxSize === 0) {
          boxSize = end - offset
        }

        if (!Number.isSafeInteger(boxSize) || boxSize < headerSize || boxSize > end - offset) break
        const bodyStart = offset + headerSize
        const boxEnd = offset + boxSize

        if (boxType === 'ispe' && bodyStart + 12 <= boxEnd) {
          const dims = {
            width: view.getUint32(bodyStart + 4, false),
            height: view.getUint32(bodyStart + 8, false),
          }
          if (dims.width === 0 || dims.height === 0) return { width: 0, height: 0 }
          best = merge(best, dims)
        } else if (
          (boxType === 'meta' && bodyStart + 4 <= boxEnd) ||
          boxType === 'iprp' ||
          boxType === 'ipco'
        ) {
          const nestedStart = boxType === 'meta' ? bodyStart + 4 : bodyStart
          const nested = findMaxIspe(nestedStart, boxEnd, depth + 1)
          if (nested) {
            if (nested.width === 0 || nested.height === 0) return nested
            best = merge(best, nested)
          }
        }
        offset = boxEnd
      }
      return best
    }

    return findMaxIspe(0, bytes.byteLength)
  }

  // Losslessly strips APP1 (EXIF/GPS/XMP), APP13 (IPTC), and COM segments from JPEG.
  static #stripJpegMetadata(bytes: Uint8Array): Uint8Array {
    if (bytes.byteLength < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const parts: Uint8Array[] = [bytes.subarray(0, 2)]
    let offset = 2
    let strippedAny = false

    while (offset < bytes.byteLength) {
      const markerStart = offset
      if (bytes[offset] !== 0xff) {
        parts.push(bytes.subarray(offset))
        break
      }
      while (offset < bytes.byteLength && bytes[offset] === 0xff) offset += 1
      if (offset >= bytes.byteLength) {
        parts.push(bytes.subarray(markerStart))
        break
      }

      const marker = bytes[offset++]
      if (marker === 0xda || marker === 0xd9) {
        parts.push(bytes.subarray(markerStart))
        break
      }
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        parts.push(bytes.subarray(markerStart, offset))
        continue
      }

      const segmentLength = offset + 2 <= bytes.byteLength ? view.getUint16(offset, false) : 0
      const segmentEnd = offset + segmentLength
      if (segmentLength < 2 || segmentEnd > bytes.byteLength) {
        parts.push(bytes.subarray(markerStart))
        break
      }

      if (marker === 0xe1 || marker === 0xed || marker === 0xfe) {
        strippedAny = true
      } else {
        parts.push(bytes.subarray(markerStart, segmentEnd))
      }
      offset = segmentEnd
    }

    return strippedAny ? ImagePayload.#concat(parts) : bytes
  }

  // Losslessly strips PNG metadata chunks (eXIf, tEXt, zTXt, iTXt).
  static #stripPngMetadata(bytes: Uint8Array): Uint8Array {
    if (bytes.byteLength < 8) return bytes

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const parts: Uint8Array[] = [bytes.subarray(0, 8)]
    let offset = 8
    let strippedAny = false

    while (offset + 12 <= bytes.byteLength) {
      const chunkEnd = offset + 12 + view.getUint32(offset, false)
      if (chunkEnd > bytes.byteLength) return bytes

      const type = ImagePayload.#readAscii(bytes, offset + 4, 4)
      if (PNG_METADATA_CHUNKS.has(type)) {
        strippedAny = true
      } else {
        parts.push(bytes.subarray(offset, chunkEnd))
      }

      offset = chunkEnd
      if (type === 'IEND') break
    }

    return strippedAny ? ImagePayload.#concat(parts) : bytes
  }

  // Losslessly strips WebP EXIF and XMP RIFF chunks and updates VP8X flags & RIFF size.
  static #stripWebpMetadata(bytes: Uint8Array): Uint8Array {
    if (bytes.byteLength < 12) return bytes

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const parts: Uint8Array[] = [bytes.subarray(0, 12)]
    let offset = 12
    let strippedAny = false

    while (offset + 8 <= bytes.byteLength) {
      const fourcc = ImagePayload.#readAscii(bytes, offset, 4)
      const chunkSize = view.getUint32(offset + 4, true)
      const chunkEnd = offset + 8 + chunkSize + (chunkSize % 2)
      if (chunkEnd > bytes.byteLength) return bytes

      if (WEBP_METADATA_CHUNKS.has(fourcc)) {
        strippedAny = true
      } else if (fourcc === 'VP8X' && chunkSize >= 10) {
        const vp8xCopy = new Uint8Array(bytes.subarray(offset, chunkEnd))
        vp8xCopy[8] &= ~(0x08 | 0x04)
        parts.push(vp8xCopy)
      } else {
        parts.push(bytes.subarray(offset, chunkEnd))
      }
      offset = chunkEnd
    }

    if (!strippedAny) return bytes
    const result = ImagePayload.#concat(parts)
    new DataView(result.buffer).setUint32(4, result.byteLength - 8, true)
    return result
  }

  static #concat(parts: Uint8Array[]): Uint8Array {
    const out = new Uint8Array(parts.reduce((sum, part) => sum + part.byteLength, 0))
    let cursor = 0
    for (const part of parts) {
      out.set(part, cursor)
      cursor += part.byteLength
    }
    return out
  }
}
