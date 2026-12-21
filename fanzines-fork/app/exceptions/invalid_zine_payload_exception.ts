import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'
import ClientConnection from '#http/client_connection'

export default class InvalidZinePayloadException extends Exception {
  static status = 422
  static code = 'E_INVALID_ZINE_PAYLOAD'

  constructor(
    message = 'The zine payload is invalid',
    readonly reason?: 'missingImage' | 'missingFont'
  ) {
    super(message)
  }

  async handle(_error: this, ctx: HttpContext) {
    if (new ClientConnection(ctx).expectsJson()) {
      // flow-allow exception-handling.md: non-Inertia useHttp editor save requests expect a JSON 422 error payload instead of an HTML redirect
      return ctx.response.status(InvalidZinePayloadException.status).send({
        code: InvalidZinePayloadException.code,
        message: this.message,
        reason: this.reason,
      })
    }

    ctx.session.flash('error', this.message)
    return ctx.response.redirect().back()
  }
}
