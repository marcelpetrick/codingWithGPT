import app from '@adonisjs/core/services/app'
import type { I18n } from '@adonisjs/i18n'
import env from '#start/env'

export default class BrowserDraftDeadline {
  readonly #deadline: number

  constructor() {
    // Only development and test servers simulate a release on boot.
    const stoppedAt =
      env.get('BROWSER_DRAFTS_STOPPED_AT') ?? (app.inProduction ? 0 : Date.now() / 1000)
    this.#deadline = (stoppedAt + 30 * 24 * 60 * 60) * 1000
  }

  forLocale(i18n: I18n) {
    if (Date.now() >= this.#deadline) return null
    return {
      raw: this.#deadline,
      formatted: i18n.formatDate(this.#deadline, {
        dateStyle: 'medium',
        timeStyle: 'long',
        timeZone: 'UTC',
      }),
    }
  }
}
