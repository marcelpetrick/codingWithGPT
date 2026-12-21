import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import BillingEntitlementSyncService from '#services/billing_entitlement_sync_service'

export default class ReceivePolarWebhookController {
  @inject()
  async handle({ request, response }: HttpContext, billingSync: BillingEntitlementSyncService) {
    const rawBody = request.raw() ?? ''
    const { webhookId, event } = await billingSync.verifyWebhook(rawBody, {
      webhookId: request.header('webhook-id'),
      webhookTimestamp: request.header('webhook-timestamp'),
      webhookSignature: request.header('webhook-signature'),
    })

    const result = await billingSync.applyPolarWebhookEvent(webhookId, event)

    // flow-allow response.md: external Polar webhook endpoint returns a 202 JSON acknowledgement
    return response.status(202).send({
      received: true,
      applied: result.applied,
    })
  }
}
