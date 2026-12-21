import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'
import ClientConnection from '#http/client_connection'

export default class ZineConflictException extends Exception {
  static status = 409
  static code = 'E_ZINE_CONFLICT'

  readonly currentVersion: number
  readonly updatedAt: string

  constructor(
    currentVersion: number,
    updatedAt: string,
    message = 'This zine was modified in another session'
  ) {
    super(message)
    this.currentVersion = currentVersion
    this.updatedAt = updatedAt
  }

  async handle(_error: this, ctx: HttpContext) {
    if (new ClientConnection(ctx).expectsJson()) {
      // flow-allow exception-handling.md: non-Inertia useHttp autosave requires a JSON 409 payload carrying currentVersion for the conflict dialog
      return ctx.response.status(ZineConflictException.status).send({
        code: ZineConflictException.code,
        message: this.message,
        currentVersion: this.currentVersion,
        updatedAt: this.updatedAt,
      })
    }

    ctx.session.flash('error', this.message)
    return ctx.response.redirect().back()
  }
}
