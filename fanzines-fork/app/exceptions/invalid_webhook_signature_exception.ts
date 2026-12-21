import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

export default class InvalidWebhookSignatureException extends Exception {
  static status = 403
  static code = 'E_INVALID_WEBHOOK_SIGNATURE'

  constructor(message = 'Invalid webhook signature') {
    super(message)
  }

  async handle(_error: this, ctx: HttpContext) {
    // flow-allow exception-handling.md: external webhook delivery requires a 403 JSON rejection, not a session redirect
    return ctx.response.status(InvalidWebhookSignatureException.status).send({
      code: InvalidWebhookSignatureException.code,
      message: 'Invalid webhook signature',
    })
  }
}
