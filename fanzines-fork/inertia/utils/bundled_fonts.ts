import { PortableFont } from '../../shared/fanzine/font_records.js'
import type { BundledFontRecord } from '../../types/fanzine.js'
import type { BundledFont, LoadedFont } from '../types/fanzine_file.js'
import { sha256Hex } from './sha256.js'

export { MAX_FONT_BYTES } from '../../shared/fanzine/library_font.js'
export { FONT_PATH } from '../../shared/fanzine/font_records.js'
export const isBundledFont = PortableFont.isReference
export const parseFontRecords = PortableFont.parseRecords

export async function loadDraftFonts(
  records: Record<string, BundledFontRecord>,
  urlForFont: (sha256: string) => string,
  isCurrent: () => boolean
) {
  const entries = new Map<string, { data: Uint8Array<ArrayBuffer> }>()
  for (const [sha256, record] of Object.entries(records)) {
    // flow-allow frontend.md: fetch private binary data without putting it into Inertia history or caches.
    const response = await fetch(urlForFont(sha256), { cache: 'no-store', redirect: 'error' })
    if (!response.ok) throw new Error('Missing document font')
    entries.set(record.path, { data: new Uint8Array(await response.arrayBuffer()) })
    if (!isCurrent()) return []
  }
  return decodeFonts(await verifyFonts(records, entries))
}

export async function verifyFonts(
  records: Record<string, BundledFontRecord>,
  entries: Map<string, { data: Uint8Array<ArrayBuffer> }>
) {
  const fonts: BundledFont[] = []
  for (const [id, record] of Object.entries(records)) {
    const data = entries.get(record.path)?.data
    if (!data || data.length !== record.bytes || (await sha256Hex(data)) !== id)
      throw new Error('Missing or damaged font')
    new PortableFont(data).verify(record)
    fonts.push({ ref: `fz-${id}`, record, data })
  }
  return fonts
}

export async function decodeFonts(fonts: BundledFont[]) {
  const loaded: LoadedFont[] = []
  for (const font of fonts) {
    // One CSS family per binary. Even Bold Italic is requested as normal to avoid synthesis.
    const face = await new FontFace(font.ref, font.data).load()
    loaded.push({ ...font, face })
  }
  return loaded
}
