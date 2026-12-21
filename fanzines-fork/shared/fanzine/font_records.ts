import type { BundledFontRecord, BundledFontRef } from '../../types/fanzine.js'
import { SHA256_HEX_PATTERN, ZineDocumentParser } from './document.js'
import { MAX_FONT_BYTES, StaticFont } from './library_font.js'

export const FONT_PATH = /^fonts\/([0-9a-f]{64})\.(ttf|otf)$/

export class PortableFont {
  constructor(private readonly data: Uint8Array) {}

  static isReference(family: string): family is BundledFontRef {
    return family.startsWith('fz-') && SHA256_HEX_PATTERN.test(family.slice(3))
  }

  static #validName(value: unknown): value is string {
    return typeof value === 'string' && value.trim().length > 0 && value.length <= 255
  }

  static parseRecords(raw: unknown) {
    if (!ZineDocumentParser.isPlainRecord(raw)) throw new Error('Missing fonts')
    const fonts: Record<string, BundledFontRecord> = {}
    for (const [id, value] of Object.entries(raw)) {
      if (!ZineDocumentParser.isPlainRecord(value)) throw new Error('Invalid font')
      const { family, style, weight, bytes, path, notices } = value
      if (
        !SHA256_HEX_PATTERN.test(id) ||
        typeof path !== 'string' ||
        FONT_PATH.exec(path)?.[1] !== id ||
        !PortableFont.#validName(family) ||
        !PortableFont.#validName(style) ||
        typeof weight !== 'number' ||
        !Number.isInteger(weight) ||
        weight < 1 ||
        weight > 1000 ||
        typeof bytes !== 'number' ||
        !Number.isInteger(bytes) ||
        bytes < 12 ||
        bytes > MAX_FONT_BYTES ||
        !Array.isArray(notices) ||
        notices.some((n) => typeof n !== 'string' || !n.trim())
      )
        throw new Error('Invalid font metadata')
      fonts[id] = { family, style, weight, bytes, path, notices }
    }
    if (!Object.keys(fonts).length) throw new Error('Empty fonts')
    return fonts
  }

  // Some native decoders accept a face with a broken character map and silently
  // substitute another font. Check the encoding directory before registration.
  #checkCharacterMap(table: DataView) {
    const count = table.getUint16(2)
    const directoryEnd = 4 + count * 8
    if (table.getUint16(0) !== 0 || !count || directoryEnd > table.byteLength)
      throw new Error('Invalid character map')
    for (let i = 4; i < directoryEnd; i += 8) {
      const start = table.getUint32(i + 4)
      if (start < directoryEnd || start + 4 > table.byteLength)
        throw new Error('Invalid encoding offset')
      const format = table.getUint16(start)
      const length =
        format < 8 ? table.getUint16(start + 2) : table.getUint32(start + (format === 14 ? 2 : 4))
      if (length < 6 || start + length > table.byteLength)
        throw new Error('Invalid encoding length')
    }
  }

  // Check the SFNT directory before giving the browser the original file for full decoding.
  verify(record: Pick<BundledFontRecord, 'family' | 'style' | 'weight' | 'path'>) {
    const data = this.data
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
    const ttf = record.path.endsWith('.ttf')
    if (view.getUint32(0) !== (ttf ? 0x00010000 : 0x4f54544f)) throw new Error('Wrong font format')
    const count = view.getUint16(4)
    const directoryEnd = 12 + count * 16
    const tables = new Map<string, DataView>()
    for (let i = 12; i < directoryEnd; i += 16) {
      const tag = String.fromCharCode(...data.subarray(i, i + 4))
      const offset = view.getUint32(i + 8)
      const length = view.getUint32(i + 12)
      if (
        offset % 4 !== 0 ||
        offset < directoryEnd ||
        offset + length > data.length ||
        tables.has(tag)
      )
        throw new Error('Invalid table')
      tables.set(tag, new DataView(data.buffer, data.byteOffset + offset, length))
    }
    const expectedFamily = record.family.normalize('NFC')
    const expectedStyle = record.style.normalize('NFC')
    const required = [
      'head',
      'cmap',
      'name',
      'hhea',
      'hmtx',
      'maxp',
      'OS/2',
      ...(ttf ? ['glyf', 'loca'] : ['CFF ']),
    ]
    if (
      tables.has('fvar') ||
      tables.has('CFF2') ||
      required.some((tag) => !tables.get(tag)?.byteLength) ||
      tables.get('head')!.getUint32(12) !== 0x5f0f3cf5 ||
      tables.get('OS/2')!.getUint16(4) !== record.weight ||
      !StaticFont.namePairs(tables.get('name')!).some(
        ({ family, style }) => family === expectedFamily && style === expectedStyle
      )
    )
      throw new Error('Invalid or unsupported face')
    this.#checkCharacterMap(tables.get('cmap')!)
    StaticFont.verifyChecksum(view)
  }
}
