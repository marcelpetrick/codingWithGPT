import { inject } from '@adonisjs/core'
import ZineDuplicationService from '#services/zine_duplication_service'
import type { HttpContext } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'
import RequestLocale from '#http/request_locale'
import ZinePolicy from '#policies/zine_policy'
import { duplicateZineValidator } from '#validators/zine'

export default class ZineDuplicatesController {
  @inject()
  async store(
    { auth, bouncer, i18n, params, request, response, session }: HttpContext,
    duplication: ZineDuplicationService
  ) {
    const user = auth.getUserOrFail()
    const source = await user.related('zines').query().where('id', params.id).firstOrFail()

    await bouncer.with(ZinePolicy).authorize('view', source)
    await bouncer.with(ZinePolicy).authorize('create')

    const { locale, handoffKey, expectedVersion } =
      await request.validateUsing(duplicateZineValidator)
    const uiI18n = locale ? new RequestLocale(locale).i18n() : i18n

    const { zine, created } = await duplication.duplicate(
      user,
      source,
      uiI18n,
      handoffKey,
      expectedVersion
    )
    if (!created) {
      await bouncer.with(ZinePolicy).authorize('view', zine)
    } else {
      const posthog = await app.container.make('posthog')
      posthog?.capture({
        distinctId: String(user.id),
        event: 'zine_cloud_duplicated',
        properties: {
          app: 'fanzines',
          surface: 'server',
          format: source.format,
          paper_size: source.paperSize,
          has_cover: Boolean(zine.coverKey),
        },
      })
    }

    session.flash('success', uiI18n.t('zines.flash.duplicated'))
    return response.redirect().back()
  }
}
