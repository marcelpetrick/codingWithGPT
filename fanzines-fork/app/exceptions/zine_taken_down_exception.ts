import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'
import ClientConnection from '#http/client_connection'

export default class ZineTakenDownException extends Exception {
  static status = 403
  static code = 'E_ZINE_TAKEN_DOWN'

  constructor(message = 'This fanzine was taken down by moderation and cannot be republished') {
    super(message)
  }

  async handle(_error: this, ctx: HttpContext) {
    if (new ClientConnection(ctx).expectsJson()) {
      // flow-allow exception-handling.md: non-Inertia useHttp publish calls expect a JSON 403 payload
      return ctx.response.status(ZineTakenDownException.status).send({
        code: ZineTakenDownException.code,
        message: this.message,
      })
    }

    ctx.session.flash('error', this.message)
    return ctx.response.redirect().back()
  }
}
