export const DEFAULT_LOCALE = 'es' as const

export type AppLocale = 'es' | 'en' | 'fr' | 'pt-br'

export type LocaleMeta = {
  code: AppLocale
  language: string
  ogLocale: string
  name: string
  shortName: string
  isDefault: boolean
  imageVariant: 'es' | 'en'
}

const LOCALE_ROWS: ReadonlyArray<
  readonly [AppLocale, string, string, string, string, boolean, 'es' | 'en']
> = [
  ['es', 'es', 'es_LA', 'Español', 'ES', true, 'es'],
  ['en', 'en', 'en_US', 'English', 'EN', false, 'en'],
  ['fr', 'fr', 'fr_FR', 'Français', 'FR', false, 'en'],
  ['pt-br', 'pt-BR', 'pt_BR', 'Português (Brasil)', 'PT', false, 'en'],
]

export const LOCALES: readonly LocaleMeta[] = LOCALE_ROWS.map(
  ([code, language, ogLocale, name, shortName, isDefault, imageVariant]) => ({
    code,
    language,
    ogLocale,
    name,
    shortName,
    isDefault,
    imageVariant,
  })
)

export const LOCALE_BY_CODE = Object.fromEntries(
  LOCALES.map((item) => [item.code, item])
) as Record<AppLocale, LocaleMeta>

const PREFIXED_LOCALES: readonly AppLocale[] = LOCALES.filter((item) => !item.isDefault).map(
  (item) => item.code
)

export const LOCALE_MATCHER = new RegExp(`^(${PREFIXED_LOCALES.join('|')})$`)
