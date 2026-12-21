import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'
import ClientConnection from '#http/client_connection'

export default class BillingUnavailableException extends Exception {
  static status = 503
  static code = 'E_BILLING_UNAVAILABLE'

  constructor(message = 'Billing is temporarily unavailable') {
    super(message)
  }

  async handle(_error: this, ctx: HttpContext) {
    const localizedMessage = ctx.i18n.t('billing.errors.unavailable')
    if (new ClientConnection(ctx).expectsJson()) {
      // flow-allow exception-handling.md: JSON API callers expect a structured error payload
      return ctx.response.status(BillingUnavailableException.status).send({
        code: BillingUnavailableException.code,
        message: localizedMessage,
      })
    }

    ctx.session.flash('error', localizedMessage)
    return ctx.response.redirect().back()
  }
}
