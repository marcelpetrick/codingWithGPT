import logger from '@adonisjs/core/services/logger'
import billingConfig from '#config/billing'
import BillingUnavailableException from '#exceptions/billing_unavailable_exception'
import type {
  PolarCheckoutRequest,
  PolarCheckoutSession,
  PolarCustomerPortalRequest,
  PolarCustomerPortalSession,
} from '../../types/billing.js'

const REQUEST_TIMEOUT_MS = 10_000

export default class PolarGatewayService {
  async createCheckout(params: PolarCheckoutRequest): Promise<PolarCheckoutSession> {
    const prices = params.prices.map(({ currency, amount }) => ({
      amount_type: 'fixed',
      price_currency: currency.toLowerCase(),
      price_amount: amount,
    }))
    const body = await this.#postJson(
      '/v1/checkouts/',
      {
        products: [params.productId],
        currency: prices[0].price_currency,
        prices: { [params.productId]: prices },
        customer_ip_address: params.customerIpAddress,
        external_customer_id: String(params.userId),
        customer_email: params.email,
        ...(params.name ? { customer_name: params.name } : {}),
        success_url: params.successUrl,
        locale: params.locale,
        metadata: { user_id: String(params.userId) },
      },
      'Polar checkout'
    )

    if (typeof body.id !== 'string' || typeof body.url !== 'string') {
      this.#unavailable('Polar checkout response missing id or url')
    }
    return { id: body.id, url: body.url }
  }

  async createCustomerPortalSession(
    params: PolarCustomerPortalRequest
  ): Promise<PolarCustomerPortalSession> {
    const body = await this.#postJson(
      '/v1/customer-sessions/',
      { external_customer_id: params.externalCustomerId, return_url: params.returnUrl },
      'Polar customer portal'
    )

    if (typeof body.customer_portal_url !== 'string') {
      this.#unavailable('Polar customer portal response missing customer_portal_url')
    }

    let portalUrl: URL
    try {
      portalUrl = new URL(body.customer_portal_url)
    } catch {
      this.#unavailable('Polar customer portal response returned an invalid customer_portal_url')
    }

    portalUrl.searchParams.set('locale', params.locale)
    return { customerPortalUrl: portalUrl.toString() }
  }

  #unavailable(message: string, meta?: Record<string, unknown>): never {
    if (meta) logger.error(meta, message)
    else logger.error(message)
    throw new BillingUnavailableException()
  }

  async #postJson(
    path: string,
    payload: Record<string, unknown>,
    label: string
  ): Promise<Record<string, unknown>> {
    const token = billingConfig.accessToken
    if (!token) {
      this.#unavailable('Polar access token is not configured', { endpoint: path })
    }

    let response: Response
    try {
      response = await fetch(`${billingConfig.apiBaseUrl}${path}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
    } catch (error) {
      this.#unavailable(`${label} request failed`, { err: error })
    }

    if (!response.ok) {
      this.#unavailable(`${label} endpoint returned an error`, { status: response.status })
    }

    const body = await response.json().catch(() => null)
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      this.#unavailable(`${label} response body is not a JSON object`)
    }
    return body as Record<string, unknown>
  }
}
