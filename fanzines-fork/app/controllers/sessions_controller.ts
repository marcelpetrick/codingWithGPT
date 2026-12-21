import app from '@adonisjs/core/services/app'
import type { HttpContext } from '@adonisjs/core/http'
import RequestLocale from '#http/request_locale'

export default class SessionsController {
  async show({ auth, response }: HttpContext) {
    response.header('Cache-Control', 'private, no-store')
    return { userId: auth.getUserOrFail().id }
  }

  async create({ i18n, inertia, session }: HttpContext) {
    session.put('auth_locale', i18n.locale)
    return inertia.render('auth/login', {})
  }

  async destroy({ auth, i18n, inertia, response, session }: HttpContext) {
    const locale = new RequestLocale(i18n.locale)
    const userId = auth.user ? String(auth.user.id) : null
    await auth.use('web').logout()

    if (userId) {
      const posthog = await app.container.make('posthog')
      posthog?.capture({
        distinctId: userId,
        event: 'user_logged_out',
        properties: { app: 'fanzines', surface: 'server', locale: locale.code },
      })
    }

    inertia.clearHistory()
    session.flash('success', i18n.t('auth.flash.loggedOut'))
    return locale.redirect(response, 'home')
  }
}
