import app from '@adonisjs/core/services/app'
import { defineConfig, formatters, loaders } from '@adonisjs/i18n'
import { DEFAULT_LOCALE } from '#values/locales'

const i18nConfig = defineConfig({
  defaultLocale: DEFAULT_LOCALE,
  formatter: formatters.icu(),

  loaders: [
    loaders.fs({
      location: app.languageFilesPath(),
    }),
  ],
})

export default i18nConfig
