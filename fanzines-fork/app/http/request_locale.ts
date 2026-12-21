import { I18n } from '@adonisjs/i18n'
import i18nManager from '@adonisjs/i18n/services/main'
import type { HttpContext } from '@adonisjs/core/http'
import { urlFor } from '@adonisjs/core/services/url_builder'
import { DEFAULT_LOCALE, LOCALES, LOCALE_BY_CODE, type AppLocale } from '#values/locales'

export default class RequestLocale {
  readonly code: AppLocale

  constructor(raw?: string | null) {
    this.code = raw && Object.hasOwn(LOCALE_BY_CODE, raw) ? (raw as AppLocale) : DEFAULT_LOCALE
  }

  static fromContext(ctx: Partial<HttpContext>): RequestLocale {
    return new RequestLocale(ctx.i18n?.locale)
  }

  static fromOptional(raw?: string | null): RequestLocale | null {
    return raw && Object.hasOwn(LOCALE_BY_CODE, raw) ? new RequestLocale(raw) : null
  }

  meta() {
    return LOCALE_BY_CODE[this.code]
  }

  isDefault() {
    return this.code === DEFAULT_LOCALE
  }

  i18n(): I18n {
    return i18nManager.locale(this.code)
  }

  applyTo(ctx: HttpContext): I18n {
    const active = this.i18n()
    ctx.i18n = active
    ctx.containerResolver.bindValue(I18n, active)
    if ('view' in ctx) {
      ctx.view.share({ i18n: active, locale: this.meta(), locales: LOCALES })
    }
    return active
  }

  fallbackOgImageUrl(baseUrl: string): string {
    return this.isDefault()
      ? `${baseUrl}/images/og-fanzines.png`
      : `${baseUrl}/images/og-fanzines-${this.code}.png`
  }

  url(
    route:
      | 'home'
      | 'sessions.create'
      | 'pro_pages.show'
      | 'support_messages.create'
      | 'zines.index'
      | 'editor',
    options?: { qs?: Record<string, string | number | boolean | null | undefined> }
  ): string {
    if (this.isDefault()) {
      return urlFor(route, [], options)
    }
    return urlFor(`localized.${route}`, { locale: this.code }, options)
  }

  redirect(
    response: HttpContext['response'],
    route:
      | 'home'
      | 'sessions.create'
      | 'pro_pages.show'
      | 'support_messages.create'
      | 'zines.index'
      | 'editor',
    options: { forwardQs?: boolean; qs?: Record<string, string> } = {}
  ) {
    const redirect =
      options.forwardQs === false ? response.redirect().withQs(false) : response.redirect()
    if (options.qs) redirect.withQs(options.qs)
    if (this.isDefault()) {
      return redirect.toRoute(route)
    }
    return redirect.toRoute(`localized.${route}`, { locale: this.code })
  }
}
