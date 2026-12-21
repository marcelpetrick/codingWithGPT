// flow-allow cryptography.md: test helper generates Polar Standard Webhooks HMAC-SHA256 signatures
import { createHmac } from 'node:crypto'
import string from '@adonisjs/core/helpers/string'
import billingConfig from '#config/billing'
import BillingUnavailableException from '#exceptions/billing_unavailable_exception'
import PolarGatewayService from '#services/polar_gateway_service'
import type {
  PolarCheckoutRequest,
  PolarCheckoutSession,
  PolarCustomerPortalRequest,
  PolarCustomerPortalSession,
} from '../../types/billing.js'

export class FakePolarGatewayService extends PolarGatewayService {
  readonly checkouts: Array<{ request: PolarCheckoutRequest; response: PolarCheckoutSession }> = []
  readonly portalSessions: Array<{
    request: PolarCustomerPortalRequest
    response: PolarCustomerPortalSession
  }> = []
  shouldFail = false

  override async createCheckout(params: PolarCheckoutRequest): Promise<PolarCheckoutSession> {
    if (this.shouldFail) {
      throw new BillingUnavailableException()
    }

    const id = `chk_${string.random(12)}`
    const response: PolarCheckoutSession = {
      id,
      url: `https://sandbox.polar.sh/checkout/${id}`,
    }
    this.checkouts.push({ request: params, response })
    return response
  }

  override async createCustomerPortalSession(
    params: PolarCustomerPortalRequest
  ): Promise<PolarCustomerPortalSession> {
    if (this.shouldFail) {
      throw new BillingUnavailableException()
    }

    const token = `polar_mst_${string.random(12)}`
    const portalUrl = new URL(`https://sandbox.polar.sh/portal/${token}`)
    portalUrl.searchParams.set('locale', params.locale)
    const response: PolarCustomerPortalSession = {
      customerPortalUrl: portalUrl.toString(),
    }
    this.portalSessions.push({ request: params, response })
    return response
  }
}

export function signPolarWebhookRequest(
  rawBody: string,
  options: {
    webhookId?: string
    timestampSeconds?: number
    secret?: string
    mode?: 'standard' | 'legacy'
  } = {}
): Record<string, string> {
  const webhookId = options.webhookId ?? `msg_${string.random(16)}`
  const timestamp = String(options.timestampSeconds ?? Math.floor(Date.now() / 1000))
  const secret = options.secret ?? billingConfig.webhookSecret ?? ''
  const mode = options.mode ?? 'standard'

  const key =
    mode === 'legacy'
      ? Buffer.from(secret, 'utf8')
      : Buffer.from(
          secret.startsWith('whsec_')
            ? secret.slice('whsec_'.length)
            : secret.startsWith('polar_whs_')
              ? secret.slice('polar_whs_'.length)
              : secret,
          'base64'
        )

  // flow-allow cryptography.md: test helper mirrors Polar Standard Webhooks HMAC-SHA256 format
  const signature = createHmac('sha256', key)
    .update(`${webhookId}.${timestamp}.${rawBody}`, 'utf8')
    .digest('base64')

  return {
    'Content-Type': 'application/json',
    'webhook-id': webhookId,
    'webhook-timestamp': timestamp,
    'webhook-signature': `v1,${signature}`,
  }
}
