import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'
import ClientConnection from '#http/client_connection'

export default class PublicationConflictException extends Exception {
  static status = 409
  static code = 'E_PUBLICATION_CONFLICT'

  async handle(_error: this, ctx: HttpContext) {
    const message = ctx.i18n.t('zines.share.staleReview')
    if (new ClientConnection(ctx).expectsJson()) {
      // flow-allow exception-handling.md: the sharing dialog uses JSON 409 to offer a fresh review.
      return ctx.response.status(409).send({ code: PublicationConflictException.code, message })
    }

    ctx.session.flash('error', message)
    return ctx.response.redirect().back()
  }
}
