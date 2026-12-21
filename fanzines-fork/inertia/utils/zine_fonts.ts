import { isBundledFont } from './bundled_fonts.js'
import type { BundledFontRef } from '../../types/fanzine.js'
import type { LoadedFont } from '../types/fanzine_file.js'
import type { TextElement, ZineElement, ZineElementDraft } from '../types/zine.js'

export const FONT_CATEGORIES = ['display', 'serif', 'mono', 'handwritten', 'sans'] as const

export type FontCategory = (typeof FONT_CATEGORIES)[number]

const FONT_DEFINITIONS = [
  ['Anton', 'display', true, "Impact, 'Arial Narrow Bold', sans-serif"],
  ['Archivo Black', 'display', true, "'Arial Black', Impact, sans-serif"],
  ['Syne', 'display', true, 'Arial, sans-serif'],
  ['Bangers', 'display', true, 'Impact, fantasy'],
  ['Henny Penny', 'display', true, 'fantasy, cursive'],
  ['Impact', 'display', false, "'Arial Narrow Bold', sans-serif"],
  ['Playfair Display', 'serif', true, 'Georgia, serif'],
  ['EB Garamond', 'serif', true, 'Georgia, serif'],
  ['Newsreader', 'serif', true, 'Georgia, serif'],
  ['Instrument Serif', 'serif', true, 'Georgia, serif'],
  ['Georgia', 'serif', false, 'serif'],
  ['Special Elite', 'mono', true, "'Courier New', monospace"],
  ['IBM Plex Mono', 'mono', true, "'Courier New', monospace"],
  ['Syne Mono', 'mono', true, "'Courier New', monospace"],
  ['Courier New', 'mono', false, 'monospace'],
  ['Coming Soon', 'handwritten', true, 'cursive'],
  ['Caveat', 'handwritten', true, 'cursive'],
  ['Permanent Marker', 'handwritten', true, 'cursive'],
  ['Mountains of Christmas', 'handwritten', true, 'cursive'],
  ['Outfit', 'sans', true, 'Arial, sans-serif'],
  ['Space Grotesk', 'sans', true, 'Arial, sans-serif'],
  ['Bricolage Grotesque', 'sans', true, 'Arial, sans-serif'],
  ['Instrument Sans', 'sans', true, 'Arial, sans-serif'],
  ['Work Sans', 'sans', true, 'Arial, sans-serif'],
  ['Archivo', 'sans', true, 'Arial, sans-serif'],
  ['Arial', 'sans', false, 'Helvetica, sans-serif'],
] as const satisfies ReadonlyArray<readonly [string, FontCategory, boolean, string]>

type BuiltInFont = (typeof FONT_DEFINITIONS)[number][0]
export type FontOption = BuiltInFont | BundledFontRef

export const FONT_OPTIONS = FONT_DEFINITIONS.map(([family]) => family) as readonly BuiltInFont[]

export type ZineFontMeta = {
  family: BuiltInFont
  category: FontCategory
  isWebFont: boolean
  fallback: string
}

export type ZineFontGroup = {
  category: FontCategory
  fonts: readonly ZineFontMeta[]
}

export const DEFAULT_TEXT_FONT: FontOption = 'Outfit'
const FONT_LOAD_TIMEOUT_MS = 2500

export const HOME_PREVIEW_FONTS_STYLESHEET_HREF =
  'https://fonts.googleapis.com/css2?family=Anton&family=Instrument+Serif&display=swap'

export const EDITOR_FONTS_STYLESHEET_HREF =
  'https://fonts.googleapis.com/css2?family=Anton&family=Archivo:ital,wght@0,400;0,700;1,400&family=Archivo+Black&family=Bangers&family=Bricolage+Grotesque:wght@400;700&family=Caveat:wght@400;700&family=Coming+Soon&family=EB+Garamond:ital,wght@0,400;0,700;1,400&family=Henny+Penny&family=IBM+Plex+Mono:ital,wght@0,400;0,700;1,400&family=Instrument+Sans:ital,wght@0,400;0,700;1,400&family=Instrument+Serif:ital@0;1&family=Mountains+of+Christmas:wght@400;700&family=Newsreader:ital,wght@0,400;0,700;1,400&family=Outfit:wght@400;700&family=Permanent+Marker&family=Playfair+Display:ital,wght@0,400;0,700;1,400&family=Space+Grotesk:wght@400;700&family=Special+Elite&family=Syne:wght@400;700&family=Syne+Mono&family=Work+Sans:ital,wght@0,400;0,700;1,400&display=swap'

export function ensureFontStylesheet(href: string, key: string): void {
  if (typeof document === 'undefined' || !document.head) return
  if (document.head.querySelector(`link[data-zine-fonts="${key}"]`)) return

  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = href
  link.dataset.zineFonts = key
  link.addEventListener('error', () => link.remove(), { once: true })

  // Keep the self-hosted Latin faces after Google Fonts so they win when both are available.
  if (key === 'offline') {
    document.head.append(link)
    return
  }
  const firstSheet = document.head.querySelector('link[rel="stylesheet"], style')
  document.head.insertBefore(link, firstSheet)
}

export const ZINE_FONTS = Object.fromEntries(
  FONT_DEFINITIONS.map(([family, category, webFont, fallback]) => [
    family,
    { family, category, isWebFont: webFont, fallback },
  ])
) as Record<BuiltInFont, ZineFontMeta>

export const ZINE_FONT_GROUPS: readonly ZineFontGroup[] = FONT_CATEGORIES.map((category) => ({
  category,
  fonts: FONT_OPTIONS.map((family) => ZINE_FONTS[family]).filter(
    (meta) => meta.category === category
  ),
}))

export function isWebFont(fontFamily: string): boolean {
  return ZINE_FONTS[fontFamily as BuiltInFont]?.isWebFont ?? false
}

export function getFontCssStack(fontFamily: FontOption): string {
  const meta = isBundledFont(fontFamily) ? undefined : ZINE_FONTS[fontFamily]
  return meta ? `"${meta.family}", ${meta.fallback}` : `"${fontFamily}", sans-serif`
}

type TextFontStyle = TextElement['fontStyle']

type FontFaceLoader = {
  load: (font: string, text?: string) => Promise<ReadonlyArray<unknown>>
  check?: (font: string, text?: string) => boolean
}

export type EnsureFontOptions = {
  // Renderers supply the document faces. Background web font warmups skip already decoded files.
  fonts?: LoadedFont[]
  text?: string
  timeoutMs?: number
  fontSet?: FontFaceLoader | null
  waitForStylesheets?: (timeoutMs: number) => Promise<boolean>
}

// Deduplicates concurrent and completed loads per face + non-ASCII character subset;
// timeouts, rejections, empty matches, and stale faces removed on navigation are evicted.
const fontLoadCache = new Map<string, { promise: Promise<void>; settled: boolean }>()

export function resetFontLoadCache() {
  fontLoadCache.clear()
}

export function formatFontLoadDescriptor(
  fontFamily: string,
  fontStyle: TextFontStyle = 'normal'
): string {
  if (fontStyle === 'bold') return `700 16px "${fontFamily}"`
  if (fontStyle === 'italic') return `italic 400 16px "${fontFamily}"`
  return `400 16px "${fontFamily}"`
}

// Sorted unique non-ASCII characters in `text`: Google Fonts splits extended Latin,
// Vietnamese, Cyrillic, etc. into separate unicode-range files.
export function getNonAsciiSignature(text = ''): string {
  const chars = new Set<string>()
  for (const char of text) {
    if ((char.codePointAt(0) ?? 0) > 127) chars.add(char)
  }
  return Array.from(chars).sort().join('')
}

function resolveFontSet(options?: EnsureFontOptions): FontFaceLoader | null {
  if (options && 'fontSet' in options) return options.fontSet ?? null
  if (typeof document === 'undefined' || typeof document.fonts?.load !== 'function') return null
  return document.fonts
}

function waitForPendingStylesheets(timeoutMs: number): Promise<boolean> {
  if (typeof document === 'undefined' || !document.head || timeoutMs <= 0) {
    return Promise.resolve(false)
  }

  const pending = Array.from(
    document.head.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')
  ).filter((link) => !link.sheet)
  if (pending.length === 0) return Promise.resolve(false)

  return new Promise<boolean>((resolve) => {
    let remaining = pending.length
    let settled = false
    const finish = (didWait: boolean) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      for (const link of pending) {
        link.removeEventListener('load', onDone)
        link.removeEventListener('error', onDone)
      }
      resolve(didWait)
    }
    const onDone = () => {
      if (--remaining <= 0) finish(true)
    }
    const timer = setTimeout(() => finish(true), timeoutMs)
    for (const link of pending) {
      link.addEventListener('load', onDone, { once: true })
      link.addEventListener('error', onDone, { once: true })
    }
  })
}

function loadFontFaceWithTimeout(
  fontSet: FontFaceLoader,
  descriptor: string,
  sample: string,
  timeoutMs: number,
  expected?: FontFace
): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let settled = false
    const finish = (loaded: boolean) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(loaded)
    }
    const timer = setTimeout(() => finish(false), Math.max(0, timeoutMs))

    try {
      Promise.resolve(
        sample === ' ' ? fontSet.load(descriptor) : fontSet.load(descriptor, sample)
      ).then(
        (faces) =>
          finish(
            expected
              ? faces.length === 1 && faces[0] === expected
              : !Array.isArray(faces) || faces.length > 0
          ),
        () => finish(false)
      )
    } catch {
      finish(false)
    }
  })
}

function isFontFaceLoaded(fontSet: FontFaceLoader, descriptor: string, sample: string): boolean {
  if (typeof fontSet.check !== 'function') return true
  try {
    return sample === ' ' ? fontSet.check(descriptor) : fontSet.check(descriptor, sample)
  } catch {
    return true
  }
}

export class BundledFontError extends Error {
  constructor(readonly label: string) {
    super('Bundled font unavailable')
  }
}

export function requireDocumentFace(family: BundledFontRef, fonts?: LoadedFont[]) {
  const font = fonts?.find((item) => item.ref === family)
  if (!font || font.face.status !== 'loaded' || !document.fonts.has(font.face)) {
    throw new BundledFontError(font ? `${font.record.family} ${font.record.style}` : family)
  }
  return font
}

export async function ensureFontLoaded(
  fontFamily: string,
  fontStyle: TextFontStyle = 'normal',
  options?: EnsureFontOptions
): Promise<void> {
  if (isBundledFont(fontFamily)) {
    const font = requireDocumentFace(fontFamily, options?.fonts)
    const loaded = await loadFontFaceWithTimeout(
      document.fonts,
      formatFontLoadDescriptor(fontFamily),
      options?.text || ' ',
      FONT_LOAD_TIMEOUT_MS,
      font.face
    )
    if (!loaded || !document.fonts.has(font.face))
      throw new BundledFontError(`${font.record.family} ${font.record.style}`)
    return
  }
  if (!isWebFont(fontFamily)) return
  const fontSet = resolveFontSet(options)
  if (!fontSet) return

  const descriptor = formatFontLoadDescriptor(fontFamily, fontStyle)
  const signature = getNonAsciiSignature(options?.text)
  const sample = signature ? ` ${signature}` : ' '
  const cacheKey = `${descriptor}|${signature}`

  const existing = fontLoadCache.get(cacheKey)
  if (existing) {
    if (!existing.settled || isFontFaceLoaded(fontSet, descriptor, sample)) {
      await existing.promise
      return
    }
    fontLoadCache.delete(cacheKey)
  }

  const timeoutMs = options?.timeoutMs ?? FONT_LOAD_TIMEOUT_MS
  const waitForSheets = options?.waitForStylesheets ?? waitForPendingStylesheets
  const entry = { settled: false, promise: Promise.resolve() }

  entry.promise = (async () => {
    const startedAt = Date.now()
    let loaded = await loadFontFaceWithTimeout(fontSet, descriptor, sample, timeoutMs)
    if (!loaded) {
      const remainingMs = timeoutMs - (Date.now() - startedAt)
      if (remainingMs > 0 && (await waitForSheets(remainingMs))) {
        const retryTimeoutMs = Math.max(0, timeoutMs - (Date.now() - startedAt))
        if (retryTimeoutMs > 0) {
          loaded = await loadFontFaceWithTimeout(fontSet, descriptor, sample, retryTimeoutMs)
        }
      }
    }
    entry.settled = true
    if (!loaded && fontLoadCache.get(cacheKey) === entry) fontLoadCache.delete(cacheKey)
  })()

  fontLoadCache.set(cacheKey, entry)
  await entry.promise
}

export async function ensureZineFontsLoaded(
  elements: ReadonlyArray<ZineElement | ZineElementDraft>,
  options?: EnsureFontOptions
): Promise<void> {
  const faces = new Map<
    string,
    { fontFamily: FontOption; fontStyle: TextFontStyle; text: string }
  >()
  for (const element of elements) {
    if (
      element.type !== 'text' ||
      (!isWebFont(element.fontFamily) && !(options?.fonts && isBundledFont(element.fontFamily)))
    )
      continue
    const descriptor = formatFontLoadDescriptor(element.fontFamily, element.fontStyle)
    const existing = faces.get(descriptor)
    if (existing) existing.text += element.text
    else
      faces.set(descriptor, {
        fontFamily: element.fontFamily,
        fontStyle: element.fontStyle,
        text: element.text,
      })
  }
  if (faces.size === 0) return

  await Promise.all(
    Array.from(faces.values(), ({ fontFamily, fontStyle, text }) =>
      ensureFontLoaded(fontFamily, fontStyle, { ...options, text })
    )
  )
}
