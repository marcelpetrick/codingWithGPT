import type { Data } from '@generated/data'
import type { Registry } from '@generated/registry/schema'
import type { LoadedFont } from '~/types/fanzine_file'
import type { Paginated } from '~/types'
import { MAX_FONT_BYTES, StaticFont } from '../../shared/fanzine/library_font.js'
import { client } from '~/client'
import { buildJsonHeaders } from '~/utils/http'
import { sha256Hex } from '~/utils/sha256'
import { withDeadline } from '~/utils/with_deadline'
import { decodeFonts, parseFontRecords, verifyFonts } from '~/utils/bundled_fonts'

// flow-allow frontend.md: binary font reads and their metadata share the picker's abort signal.
async function read(url: string, signal: AbortSignal) {
  const response = await fetch(url, { headers: buildJsonHeaders(), cache: 'no-store', signal })
  if (!response.ok) throw new Error('Font unavailable')
  return response
}

export function readFontPage(
  expectedUserId: number,
  page: number,
  signal: AbortSignal,
  filter: { families?: boolean; familyOf?: number } = {}
) {
  const url = client.urlFor('my_fonts.index', {}, { qs: { expectedUserId, ...filter, page } })
  return withDeadline(signal, 10000, async (deadline) => {
    const response = await read(url, deadline)
    return (await response.json()) as Paginated<Data.FontFile>
  })
}

// Bundled names stay on this device. If a family isn't in the open picker,
// search the ordered directory locally and send only a library face ID.
async function findFamily(owner: number, family: string, signal: AbortSignal) {
  // SQLite orders the normalized keys by UTF-8 bytes.
  const ordered = (name: string) =>
    String.fromCharCode(...new TextEncoder().encode(StaticFont.nameKey(name)))
  const target = ordered(family)
  let low = 1
  let high = 1
  while (low <= high) {
    const page = Math.floor((low + high) / 2)
    const { data, metadata } = await readFontPage(owner, page, signal, { families: true })
    if (!data.length) return
    if (page === 1) high = metadata.lastPage
    if (target < ordered(data[0].family)) {
      high = page - 1
      continue
    }
    if (target <= ordered(data[data.length - 1].family)) {
      return data.find((face) => StaticFont.nameKey(face.family) === StaticFont.nameKey(family))
    }
    low = page + 1
  }
}

export async function readFontStyles(
  owner: number,
  family: string,
  directory: Data.FontFile[],
  signal: AbortSignal
) {
  const known = directory.find(
    (face) => StaticFont.nameKey(face.family) === StaticFont.nameKey(family)
  )
  const entry = known ?? (await findFamily(owner, family, signal))
  if (!entry) return []

  const styles: Data.FontFile[] = []
  for (let page = 1; ; page++) {
    const { data, metadata } = await readFontPage(owner, page, signal, { familyOf: entry.id })
    styles.push(...data)
    if (page >= metadata.lastPage) return styles
  }
}

export async function readLibraryFile(font: Data.FontFile, signal: AbortSignal) {
  const response = await read(client.urlFor('my_fonts.show', { id: font.id }), signal)
  const data = new Uint8Array(await response.arrayBuffer())
  // Verify the stored identity before giving a repaired copy its own identity.
  if (data.length > MAX_FONT_BYTES || (await sha256Hex(data)) !== font.sha256)
    throw new Error('Damaged library font')
  const repaired = StaticFont.repairLibraryChecksum(new DataView(data.buffer))
  const sha256 = repaired ? await sha256Hex(data) : font.sha256
  const format = response.headers.get('content-type') === 'font/otf' ? 'otf' : 'ttf'
  return { data, sha256, format }
}

export async function loadLibraryFont(font: Data.FontFile, signal: AbortSignal) {
  const { id, family, style, weight } = font
  const { format, sha256, notices, data } = await withDeadline(signal, 10000, async (deadline) => {
    const [file, info] = await Promise.all([
      readLibraryFile(font, deadline),
      read(client.urlFor('font_notices.show', { id }), deadline),
    ])
    const metadata = (await info.json()) as Registry['font_notices.show']['types']['response']
    return { ...file, notices: metadata.data.notices }
  })
  const path = `fonts/${sha256}.${format}`
  // Apply only a face that the editable file reader can open again.
  const records = parseFontRecords({
    [sha256]: { family, style, weight, path, notices, bytes: data.length },
  })
  const fonts = await verifyFonts(records, new Map([[path, { data }]]))
  const [loaded] = await decodeFonts(fonts)
  return { ...loaded, fromLibrary: true }
}

type FaceStyle = Pick<Data.FontFile, 'style' | 'weight'>
export type CustomFace = FaceStyle & {
  ref: `fz-${string}`
  family: string
  source?: Data.FontFile
}

export function customFamilies(fonts: LoadedFont[], library: Data.FontFile[]) {
  const families = new Map<string, CustomFace[]>()
  function add(face: CustomFace) {
    const family = StaticFont.nameKey(face.family)
    const faces = families.get(family) ?? []
    // A library entry never supersedes a style carried by the document.
    if (face.source && faces.some((item) => sameStyle(item, face))) return
    faces.push(face)
    families.set(family, faces)
  }
  for (const { ref, record } of fonts) add({ ref, ...record })
  for (const source of library) add({ ref: `fz-${source.sha256}`, ...source, source })
  for (const faces of families.values()) {
    faces.sort(
      (a, b) =>
        a.weight - b.weight ||
        Number(slanted(a)) - Number(slanted(b)) ||
        a.style.localeCompare(b.style)
    )
  }
  return [...families.values()]
}

function slanted(face: FaceStyle) {
  return /italic|oblique/i.test(face.style)
}

export function sameStyle(face: FaceStyle, current: FaceStyle) {
  return StaticFont.nameKey(face.style) === StaticFont.nameKey(current.style)
}

export function matchingFace(faces: CustomFace[], current: FaceStyle) {
  const exact = faces.find((face) => sameStyle(face, current))
  if (exact) return exact
  const regular = faces.find((face) => StaticFont.nameKey(face.style) === 'regular')
  if (regular) return regular

  // Keep the slant when possible, then minimize the difference in weight.
  const distance = (face: FaceStyle) =>
    (slanted(face) === slanted(current) ? 0 : 1000) + Math.abs(face.weight - current.weight)
  return faces.reduce((best, face) => (distance(face) < distance(best) ? face : best))
}
