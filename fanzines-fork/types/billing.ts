export type PolarEnvironment = 'sandbox' | 'production'

export type CheckoutPlanChoice = 'annual' | 'once'

export type ProMarket = {
  currency: string
  annual: number
  once: number
}

export type ProPrice = {
  currency: string
  amount: number
}

export type PolarCheckoutRequest = {
  prices: [ProPrice, ...ProPrice[]]
  customerIpAddress?: string
  userId: number
  email: string
  name: string | null
  productId: string
  successUrl: string
  locale: string
}

export type PolarCheckoutSession = {
  id: string
  url: string
}

export type PolarCustomerPortalRequest = {
  externalCustomerId: string
  returnUrl: string
  locale: string
}

export type PolarCustomerPortalSession = {
  customerPortalUrl: string
}

export type PolarWebhookHeaders = {
  webhookId: string | undefined
  webhookTimestamp: string | undefined
  webhookSignature: string | undefined
}

export type PolarCustomerPayload = {
  id?: string | null
  email?: string | null
  external_id?: string | null
}

export type PolarOrderPayload = {
  id: string
  status?: string | null
  billing_reason?: string | null
  customer_id?: string | null
  product_id?: string | null
  subscription_id?: string | null
  customer?: PolarCustomerPayload | null
}

export type PolarSubscriptionPayload = {
  id: string
  status?: string | null
  customer_id?: string | null
  product_id?: string | null
  current_period_end?: string | null
  cancel_at_period_end?: boolean | null
  customer?: PolarCustomerPayload | null
}

export type PolarSubscriptionEventType =
  | 'subscription.active'
  | 'subscription.updated'
  | 'subscription.canceled'
  | 'subscription.uncanceled'
  | 'subscription.revoked'

export type PolarWebhookEvent = {
  type: string
  timestamp?: string
  data: Record<string, unknown>
}

export type PolarWebhookProcessResult = {
  applied: boolean
  reason?:
    | 'duplicate'
    | 'ignored_event'
    | 'ignored_product'
    | 'unknown_user'
    | 'protected_lifetime'
    | 'stale_event'
    | 'invalid_payload'
}
