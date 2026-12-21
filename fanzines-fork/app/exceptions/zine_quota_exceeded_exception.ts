import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'
import ClientConnection from '#http/client_connection'

export default class ZineQuotaExceededException extends Exception {
  static status = 422
  static code = 'E_ZINE_QUOTA_EXCEEDED'

  constructor(
    message: string,
    readonly canUpgrade: boolean
  ) {
    super(message)
  }

  async handle(_error: this, ctx: HttpContext) {
    if (new ClientConnection(ctx).expectsJson()) {
      // flow-allow exception-handling.md: non-Inertia useHttp editor save/upload requests expect a JSON quota error payload
      return ctx.response.status(ZineQuotaExceededException.status).send({
        code: ZineQuotaExceededException.code,
        message: this.message,
        canUpgrade: this.canUpgrade,
        quota: 'images',
      })
    }

    ctx.session.flash('error', this.message)
    return ctx.response.redirect().back()
  }
}
