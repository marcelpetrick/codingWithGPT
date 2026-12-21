import type { AllowedAssetMimeType } from '../../types/fanzine.js'

export const ALLOWED_ASSET_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
] as const

export const ASSET_MIME_TO_EXT: Record<AllowedAssetMimeType, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
}

export const ASSET_EXT_TO_MIME: Record<string, AllowedAssetMimeType> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
}

export const ALLOWED_ASSET_EXTENSIONS = Object.keys(ASSET_EXT_TO_MIME)

// Sniffs binary magic bytes so MIME type never trusts filenames or HTTP headers.
export class ImageMimeSniffer {
  readonly #bytes: Uint8Array

  constructor(bytes: Uint8Array) {
    this.#bytes = bytes
  }

  static detect(bytes: Uint8Array): AllowedAssetMimeType | null {
    return new ImageMimeSniffer(bytes).detect()
  }

  detect(): AllowedAssetMimeType | null {
    const bytes = this.#bytes
    if (bytes.byteLength < 12) {
      return null
    }

    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    ) {
      return 'image/png'
    }

    // JPEG: FF D8 FF
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'image/jpeg'
    }

    // WebP: RIFF....WEBP
    if (this.#readAscii(0, 4) === 'RIFF' && this.#readAscii(8, 4) === 'WEBP') {
      return 'image/webp'
    }

    // GIF: GIF87a / GIF89a
    const gifHeader = this.#readAscii(0, 6)
    if (gifHeader === 'GIF87a' || gifHeader === 'GIF89a') {
      return 'image/gif'
    }

    // AVIF: ISO BMFF ftyp box with avif or avis brand
    if (bytes.byteLength < 16 || this.#readAscii(4, 4) !== 'ftyp') {
      return null
    }

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const boxSize = Math.min(view.getUint32(0, false), bytes.byteLength)
    if (boxSize < 16) {
      return null
    }

    const majorBrand = this.#readAscii(8, 4)
    if (majorBrand === 'avif' || majorBrand === 'avis') {
      return 'image/avif'
    }

    for (let offset = 16; offset + 4 <= boxSize; offset += 4) {
      const brand = this.#readAscii(offset, 4)
      if (brand === 'avif' || brand === 'avis') {
        return 'image/avif'
      }
    }

    return null
  }

  #readAscii(start: number, length: number): string {
    const bytes = this.#bytes
    let result = ''
    for (let i = start; i < start + length && i < bytes.byteLength; i++) {
      result += String.fromCharCode(bytes[i])
    }
    return result
  }
}
