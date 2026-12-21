import type { HttpContext } from '@adonisjs/core/http'
import logger from '@adonisjs/core/services/logger'
import ZinePublication from '#models/zine_publication'
import ZinePolicy from '#policies/zine_policy'
import { moderateZineValidator } from '#validators/zine_moderation'

export default class ZineModerationsController {
  async store({ auth, bouncer, i18n, params, request, response, session }: HttpContext) {
    const moderator = auth.getUserOrFail()
    // Global touch: moderator acts on a publication by id, gated by ZinePolicy.moderate.
    const publication = await ZinePublication.findOrFail(params.id)
    await bouncer.with(ZinePolicy).authorize('moderate', publication)

    const payload = await request.validateUsing(moderateZineValidator)
    const takingDown = payload.action === 'take_down'

    await publication.moderate(moderator, payload)

    logger.info(
      {
        moderatorId: moderator.id,
        publicationId: publication.id,
        zineId: publication.zineId,
        action: payload.action,
        ...(takingDown ? { hasReason: Boolean(payload.reason) } : {}),
      },
      takingDown ? 'Took down zine publication' : 'Restored zine publication'
    )

    session.flash(
      'success',
      i18n.t(takingDown ? 'admin.zines.flash.takenDown' : 'admin.zines.flash.restored')
    )
    return response.redirect().back()
  }
}
