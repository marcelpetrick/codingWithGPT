export const MAX_FONT_BYTES = 15 * 1024 * 1024
const FONT_CHECKSUM = 0xb1b0afba

/** Read a single sfnt face. Never use a supplied filename or CSS name as identity. */
export class StaticFont {
  readonly format: 'otf' | 'ttf'
  readonly family: string
  readonly style: string
  readonly weight: number
  readonly glyphs: number

  // Both the file and individual tables use big-endian words with implicit
  // zero padding in the low bytes of the final word.
  static #checksum(data: DataView) {
    let sum = 0
    let offset = 0
    for (; offset + 4 <= data.byteLength; offset += 4) sum = (sum + data.getUint32(offset)) >>> 0
    for (; offset < data.byteLength; offset++) {
      sum += data.getUint8(offset) * 256 ** (3 - (offset % 4))
    }
    return sum >>> 0
  }

  // OpenType checkSumAdjustment makes the sum of all big-endian words constant.
  // https://learn.microsoft.com/en-us/typography/opentype/spec/otff#calculating-checksums
  static verifyChecksum(file: DataView) {
    if (StaticFont.#checksum(file) !== FONT_CHECKSUM) throw new Error('Invalid font checksum')
  }

  // Older uploads checked every table but allowed a stale checkSumAdjustment.
  // Only change that word in the verified download, never in an incoming archive.
  static repairLibraryChecksum(file: DataView) {
    const delta = FONT_CHECKSUM - StaticFont.#checksum(file)
    if (!delta) return false
    const { head } = StaticFont.#readTables(file)
    head.setUint32(8, (head.getUint32(8) + delta) >>> 0)
    return true
  }

  static #readTables(file: DataView) {
    const bytes = new Uint8Array(file.buffer, file.byteOffset, file.byteLength)
    const count = file.getUint16(4)
    const tables = new Map<string, DataView>()
    let end = 12 + count * 16
    const entries = Array.from({ length: count }, (_, index) => {
      const row = 12 + index * 16
      const tag = String.fromCharCode(...bytes.subarray(row, row + 4))
      return {
        tag,
        checksum: file.getUint32(row + 4),
        offset: file.getUint32(row + 8),
        size: file.getUint32(row + 12),
      }
    })
    for (const { tag, checksum, offset, size } of entries.sort((a, b) => a.offset - b.offset)) {
      if (tables.has(tag) || offset % 4 || offset < end || offset + size > bytes.length)
        throw new Error('Invalid font directory')
      if (['fvar', 'gvar', 'CFF2'].includes(tag)) throw new Error('Unsupported variation')
      end = offset + size
      const table = new DataView(file.buffer, file.byteOffset + offset, size)
      // The head checksum treats checkSumAdjustment as zero.
      const adjustment = tag === 'head' && size >= 12 ? table.getUint32(8) : 0
      if ((StaticFont.#checksum(table) - adjustment) >>> 0 !== checksum)
        throw new Error('Damaged font table')
      tables.set(tag, table)
    }
    const head = tables.get('head')
    if (!head || head.byteLength < 54 || head.getUint32(12) !== 0x5f0f3cf5)
      throw new Error('Missing font data')
    return { tables, head }
  }

  constructor(private readonly data: Uint8Array) {
    const file = new DataView(data.buffer, data.byteOffset, data.byteLength)
    const signature = file.getUint32(0)
    if (signature !== 0x00010000 && signature !== 0x4f54544f) throw new Error('Unsupported font')
    StaticFont.verifyChecksum(file)
    this.format = signature === 0x00010000 ? 'ttf' : 'otf'
    const { tables, head } = StaticFont.#readTables(file)
    const names = tables.get('name')
    const os2 = tables.get('OS/2')
    const hhea = tables.get('hhea')
    const maxp = tables.get('maxp')
    const post = tables.get('post')
    if (
      !names ||
      !os2 ||
      !hhea ||
      !maxp ||
      !tables.has('cmap') ||
      !post ||
      post.byteLength < 32 ||
      ![0x10000, 0x20000, 0x25000, 0x30000, 0x40000].includes(post.getUint32(0)) ||
      os2.byteLength < 78 ||
      maxp.byteLength < (this.format === 'ttf' ? 32 : 6) ||
      maxp.getUint32(0) !== (this.format === 'ttf' ? 0x10000 : 0x5000) ||
      head.getUint16(18) < 16 ||
      head.getUint16(18) > 16384 ||
      names.getUint16(0) > 1
    )
      throw new Error('Missing font data')
    this.glyphs = maxp.getUint16(4)
    this.weight = os2.getUint16(4)
    if (
      post.getUint32(0) === 0x20000 &&
      (post.getUint16(32) !== this.glyphs || post.byteLength < 34 + 2 * this.glyphs)
    )
      throw new Error('Invalid glyph names')
    const metrics = hhea.getUint16(34)
    if (
      !this.glyphs ||
      !metrics ||
      metrics > this.glyphs ||
      (tables.get('hmtx')?.byteLength ?? 0) < 2 * (metrics + this.glyphs) ||
      this.weight < 1 ||
      this.weight > 1000
    )
      throw new Error('Invalid font metrics')
    if (this.format === 'otf') {
      if (tables.get('CFF ')?.getUint8(0) !== 1) throw new Error('Invalid CFF')
    } else {
      const loca = tables.get('loca')
      const glyf = tables.get('glyf')
      const long = head.getInt16(50)
      if (!loca || !glyf || (long !== 0 && long !== 1)) throw new Error('Invalid TrueType')
      let previous = 0
      for (let i = 0; i <= this.glyphs; i++) {
        const next = long ? loca.getUint32(i * 4) : loca.getUint16(i * 2) * 2
        if (next < previous || next > glyf.byteLength) throw new Error('Invalid glyph location')
        previous = next
      }
    }
    const [preferred] = StaticFont.namePairs(names).sort((a, b) => b.priority - a.priority)
    if (!preferred) throw new Error('Missing font names')
    this.family = preferred.family
    this.style = preferred.style
  }

  // Portable files may use any complete translation, even when the library prefers another.
  static namePairs(table: DataView) {
    const count = table.getUint16(2)
    const storage = table.getUint16(4)
    if (storage < 6 + count * 12 || storage > table.byteLength)
      throw new Error('Invalid name table')
    const unicode = new TextDecoder('utf-16be', { fatal: true })
    const translations = new Map<string, { priority: number; names: Map<number, string> }>()
    for (let row = 6; row < 6 + count * 12; row += 12) {
      const platform = table.getUint16(row)
      const encoding = table.getUint16(row + 2)
      const language = table.getUint16(row + 4)
      const id = table.getUint16(row + 6)
      const size = table.getUint16(row + 8)
      const offset = storage + table.getUint16(row + 10)
      if (offset + size > table.byteLength) throw new Error('Invalid name offset')
      if (![1, 2, 16, 17].includes(id) || size > 510) continue
      const bytes = new Uint8Array(table.buffer, table.byteOffset + offset, size)
      let name
      if (platform === 0 || (platform === 3 && [0, 1, 10].includes(encoding)))
        name = unicode.decode(bytes)
      else if (platform === 1 && encoding === 0) name = new TextDecoder('macintosh').decode(bytes)
      else continue
      const value = name.normalize('NFC').trim()
      if (!value || /[\p{Cc}\p{Bidi_Control}]/u.test(value)) throw new Error('Invalid name')
      const key = `${platform}-${encoding}-${language}`
      const priority = platform === 1 ? 0 : language === 0x409 ? 3 : platform === 0 ? 2 : 1
      const translation = translations.get(key) ?? { priority, names: new Map<number, string>() }
      translation.names.set(id, value)
      translations.set(key, translation)
    }

    const pairs = []
    for (const { priority, names } of translations.values()) {
      const family = names.get(1)
      const style = names.get(2)
      if (family && style) pairs.push({ family, style, priority })
      const typographicFamily = names.get(16)
      const typographicStyle = names.get(17)
      if (typographicFamily && typographicStyle) {
        pairs.push({ family: typographicFamily, style: typographicStyle, priority: priority + 4 })
        continue
      }
      // Older library entries kept a lone typographic name with its legacy
      // counterpart. Accept that spelling without preferring it over a full pair.
      if (typographicFamily && style) pairs.push({ family: typographicFamily, style, priority: -1 })
      if (family && typographicStyle) pairs.push({ family, style: typographicStyle, priority: -1 })
    }
    return pairs
  }

  static nameKey(name: string) {
    return name.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ')
  }

  familyKey() {
    return StaticFont.nameKey(this.family)
  }

  styleKey() {
    return StaticFont.nameKey(this.style)
  }

  // Use real glyphs for symbols and non-Latin faces too. HarfBuzz reads the
  // character map independently of browser fallback fonts.
  async sample() {
    const { Blob, Face, Font } = await import('harfbuzzjs')
    const face = new Face(new Blob(this.data))
    const font = new Font(face)
    const visible = (code: number) => {
      const id = font.nominalGlyph(code)
      return id && id < this.glyphs && font.glyphExtents(id)?.height
    }
    const preferred = 'Aa Éé Ññ 123'
    if (Array.from(preferred).every((char) => char === ' ' || visible(char.codePointAt(0)!)))
      return preferred
    const sample: number[] = []
    const other: number[] = []
    for (const code of face.collectUnicodes()) {
      if (code > 0x10ffff || !visible(code)) continue
      if (/[\p{L}\p{S}\p{Co}]/u.test(String.fromCodePoint(code))) sample.push(code)
      else if (other.length < 12) other.push(code)
      if (sample.length === 12) break
    }
    if (!sample.length && other.length) return String.fromCodePoint(...other)
    if (!sample.length) throw new Error('Empty face')
    return String.fromCodePoint(...sample)
  }
}
