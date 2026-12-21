import { readdirSync, readFileSync } from 'node:fs'
import type {} from '@japa/assert'

type LocaleLayouts = {
  categories: Record<string, string>
  names: Record<string, string>
  copy: Record<string, Record<string, string>>
}

export function listLocaleCodes(): string[] {
  return readdirSync(new URL('../../resources/lang', import.meta.url), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
}

export function loadLocaleLayouts() {
  return listLocaleCodes().map((code) => {
    const editor = JSON.parse(
      readFileSync(new URL(`../../resources/lang/${code}/editor.json`, import.meta.url), 'utf-8')
    ) as { layouts: LocaleLayouts }

    return { localeName: code, localeLayouts: editor.layouts }
  })
}

export function loadLocaleFontCategories() {
  return listLocaleCodes().map((code) => {
    const editor = JSON.parse(
      readFileSync(new URL(`../../resources/lang/${code}/editor.json`, import.meta.url), 'utf-8')
    ) as { inspector: { fontCategories?: Record<string, string> } }

    return { localeName: code, fontCategories: editor.inspector.fontCategories ?? {} }
  })
}

type LocalePageBackground = {
  textures: Record<string, string>
  colors: Record<string, string>
}

type LocaleImageFilters = {
  filters: Record<string, string>
  risographColors: Record<string, string>
}

export function loadLocaleImageFilters() {
  return listLocaleCodes().map((code) => {
    const editor = JSON.parse(
      readFileSync(new URL(`../../resources/lang/${code}/editor.json`, import.meta.url), 'utf-8')
    ) as { inspector?: Partial<LocaleImageFilters> }

    return {
      localeName: code,
      imageFilters: {
        filters: editor.inspector?.filters ?? {},
        risographColors: editor.inspector?.risographColors ?? {},
      },
    }
  })
}

type LocaleStarters = {
  items: Record<string, { name?: string; tagline?: string }>
}

type LocaleTemplatesPage = {
  items: Record<string, { description?: string; bestFor?: string }>
  printable?: { pdfFilename?: string; pdfPanelHint?: string }
}

export function loadLocaleStarters() {
  return listLocaleCodes().map((code) => {
    const editor = JSON.parse(
      readFileSync(new URL(`../../resources/lang/${code}/editor.json`, import.meta.url), 'utf-8')
    ) as { starters?: Partial<LocaleStarters> }

    return {
      localeName: code,
      starters: {
        items: editor.starters?.items ?? {},
      },
    }
  })
}

export function loadLocaleTemplatesPage() {
  return listLocaleCodes().map((code) => {
    const templates = JSON.parse(
      readFileSync(new URL(`../../resources/lang/${code}/templates.json`, import.meta.url), 'utf-8')
    ) as Partial<LocaleTemplatesPage>

    return {
      localeName: code,
      templatesPage: {
        items: templates.items ?? {},
        printable: templates.printable,
      },
    }
  })
}

export function loadLocalePageBackground() {
  return listLocaleCodes().map((code) => {
    const editor = JSON.parse(
      readFileSync(new URL(`../../resources/lang/${code}/editor.json`, import.meta.url), 'utf-8')
    ) as { page?: Partial<LocalePageBackground> }

    return {
      localeName: code,
      pageBackground: {
        textures: editor.page?.textures ?? {},
        colors: editor.page?.colors ?? {},
      },
    }
  })
}

export function interpolateSampleCopy(message: string) {
  return message.replaceAll('{year}', '2026').replaceAll('{month}', 'NOV 2026')
}

export function loadFlattenedLocale(locale: string): Record<string, string> {
  const sections = readdirSync(new URL(`../../resources/lang/${locale}/`, import.meta.url))
    .filter((name) => name.endsWith('.json'))
    .map((name) => name.slice(0, -5))
  const result: Record<string, string> = {}

  const flatten = (obj: Record<string, unknown>, prefix: string) => {
    for (const [key, value] of Object.entries(obj)) {
      const nextKey = `${prefix}.${key}`
      if (typeof value === 'string') {
        result[nextKey] = value
      } else if (value && typeof value === 'object') {
        flatten(value as Record<string, unknown>, nextKey)
      }
    }
  }

  for (const section of sections) {
    const raw = JSON.parse(
      readFileSync(
        new URL(`../../resources/lang/${locale}/${section}.json`, import.meta.url),
        'utf-8'
      )
    ) as Record<string, unknown>
    flatten(raw, section)
  }

  return result
}
