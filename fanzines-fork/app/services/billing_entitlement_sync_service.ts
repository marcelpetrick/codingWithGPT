// flow-allow cryptography.md: Polar Standard Webhooks requires HMAC-SHA256 verification over "{id}.{timestamp}.{rawBody}"
import { createHmac } from 'node:crypto'
import { DateTime } from 'luxon'
import { safeEqual } from '@adonisjs/core/helpers'
import app from '@adonisjs/core/services/app'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import billingConfig from '#config/billing'
import InvalidWebhookSignatureException from '#exceptions/invalid_webhook_signature_exception'
import BillingWebhookEvent from '#models/billing_webhook_event'
import User from '#models/user'
import UserEntitlement from '#models/user_entitlement'
import {
  polarOrderWebhookDataValidator,
  polarSubscriptionWebhookDataValidator,
  polarWebhookEnvelopeValidator,
} from '#validators/billing'
import { BillingKind, BillingKindSlug } from '#values/billing_kind'
import { EntitlementStatus } from '#values/entitlement_status'
import { UserPlan } from '#values/user_plan'
import type {
  PolarOrderPayload,
  PolarSubscriptionEventType,
  PolarSubscriptionPayload,
  PolarWebhookEvent,
  PolarWebhookHeaders,
  PolarWebhookProcessResult,
} from '../../types/billing.js'

const WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS = 300
const POSITIVE_INTEGER_PATTERN = /^[1-9]\d*$/
const INTEGER_TIMESTAMP_PATTERN = /^\d+$/

const SUBSCRIPTION_EVENT_STATUS = new Map<string, EntitlementStatus>([
  ['subscription.active', EntitlementStatus.ACTIVE],
  ['subscription.uncanceled', EntitlementStatus.ACTIVE],
  ['subscription.canceled', EntitlementStatus.CANCELED],
  ['subscription.revoked', EntitlementStatus.EXPIRED],
])

const SUBSCRIPTION_EVENT_TYPES = new Set<string>([
  'subscription.updated',
  ...SUBSCRIPTION_EVENT_STATUS.keys(),
])

const REMOTE_SUBSCRIPTION_STATUS = new Map<string, EntitlementStatus>([
  ['active', EntitlementStatus.ACTIVE],
  ['trialing', EntitlementStatus.ACTIVE],
  ['canceled', EntitlementStatus.CANCELED],
  ['revoked', EntitlementStatus.EXPIRED],
  ['unpaid', EntitlementStatus.EXPIRED],
  ['incomplete_expired', EntitlementStatus.EXPIRED],
])

export default class BillingEntitlementSyncService {
  async verifyWebhook(
    rawBody: string,
    headers: PolarWebhookHeaders,
    nowSeconds: number = Math.floor(Date.now() / 1000)
  ): Promise<{ webhookId: string; event: PolarWebhookEvent }> {
    const secret = billingConfig.webhookSecret
    if (!secret) {
      logger.error('Polar webhook secret is not configured')
      throw new InvalidWebhookSignatureException()
    }

    const webhookId = headers.webhookId?.trim()
    const webhookTimestamp = headers.webhookTimestamp?.trim()
    const webhookSignature = headers.webhookSignature?.trim()
    if (!rawBody || !webhookId || !webhookTimestamp || !webhookSignature) {
      this.#rejectWebhook(
        {
          hasBody: Boolean(rawBody),
          hasWebhookId: Boolean(webhookId),
          hasTimestamp: Boolean(webhookTimestamp),
          hasSignature: Boolean(webhookSignature),
        },
        'Rejected Polar webhook missing required headers or body'
      )
    }

    if (!INTEGER_TIMESTAMP_PATTERN.test(webhookTimestamp)) {
      this.#rejectWebhook({ webhookId }, 'Rejected Polar webhook with non-integer timestamp')
    }

    const skewSeconds = Math.abs(nowSeconds - Number.parseInt(webhookTimestamp, 10))
    if (skewSeconds > WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS) {
      this.#rejectWebhook(
        { webhookId, skewSeconds },
        'Rejected Polar webhook outside timestamp tolerance'
      )
    }

    const v1Signatures = webhookSignature
      .split(/\s+/)
      .filter((entry) => entry.startsWith('v1,'))
      .map((entry) => entry.slice(3))
      .filter(Boolean)
    if (v1Signatures.length === 0) {
      this.#rejectWebhook({ webhookId }, 'Rejected Polar webhook without v1 signature')
    }

    const signedContent = `${webhookId}.${webhookTimestamp}.${rawBody}`
    const isValid = this.#deriveWebhookKeys(secret).some((key) => {
      // flow-allow cryptography.md: Polar Standard Webhooks mandates HMAC-SHA256 base64 digest
      const expected = createHmac('sha256', key).update(signedContent, 'utf8').digest('base64')
      return v1Signatures.some((sig) => safeEqual(expected, sig))
    })
    if (!isValid) {
      this.#rejectWebhook({ webhookId }, 'Rejected Polar webhook with invalid signature')
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(rawBody)
    } catch {
      this.#rejectWebhook({ webhookId }, 'Rejected malformed Polar webhook JSON')
    }

    try {
      const event = await polarWebhookEnvelopeValidator.validate(parsed)
      return { webhookId, event }
    } catch (error) {
      this.#rejectWebhook({ webhookId, err: error }, 'Rejected malformed Polar webhook envelope')
    }
  }

  async applyPolarWebhookEvent(
    webhookId: string,
    event: PolarWebhookEvent
  ): Promise<PolarWebhookProcessResult> {
    let orderPayload: PolarOrderPayload | null = null
    let subscriptionPayload: PolarSubscriptionPayload | null = null

    try {
      if (event.type === 'order.paid' || event.type === 'order.refunded') {
        orderPayload = await polarOrderWebhookDataValidator.validate(event.data)
      } else if (SUBSCRIPTION_EVENT_TYPES.has(event.type)) {
        subscriptionPayload = await polarSubscriptionWebhookDataValidator.validate(event.data)
      }
    } catch (error) {
      logger.warn(
        { webhookId, eventType: event.type, err: error },
        'Ignoring Polar webhook with invalid payload shape'
      )
      return { applied: false, reason: 'invalid_payload' }
    }

    const eventTimestamp = this.#parseEventTimestamp(event.timestamp)
    let recordedWebhookEvent = false

    try {
      const result = await db.transaction(async (trx) => {
        const existingEvent = await BillingWebhookEvent.query({ client: trx })
          .where('provider', billingConfig.provider)
          .where('providerEventId', webhookId)
          .first()
        if (existingEvent) return { applied: false, reason: 'duplicate' } as const

        await BillingWebhookEvent.create(
          {
            provider: billingConfig.provider,
            providerEventId: webhookId,
            eventType: event.type,
            processedAt: DateTime.now(),
          },
          { client: trx }
        )
        recordedWebhookEvent = true

        if (event.type === 'order.paid' && orderPayload) {
          return this.#applyOrderPaid(orderPayload, eventTimestamp, trx)
        }
        if (event.type === 'order.refunded' && orderPayload) {
          return this.#applyOrderRefunded(orderPayload, eventTimestamp, trx)
        }
        if (SUBSCRIPTION_EVENT_TYPES.has(event.type) && subscriptionPayload) {
          return this.#applySubscriptionEvent(
            event.type as PolarSubscriptionEventType,
            subscriptionPayload,
            eventTimestamp,
            trx
          )
        }
        return { applied: false, reason: 'ignored_event' } as const
      })

      this.#logProcessed(webhookId, event.type, result)
      return result
    } catch (error) {
      if (!recordedWebhookEvent && this.#isDuplicateWebhookConstraintError(error)) {
        const duplicate = { applied: false, reason: 'duplicate' } as const
        this.#logProcessed(webhookId, event.type, duplicate)
        return duplicate
      }
      throw error
    }
  }

  #rejectWebhook(meta: Record<string, unknown>, message: string): never {
    logger.warn(meta, message)
    throw new InvalidWebhookSignatureException()
  }

  #logProcessed(webhookId: string, eventType: string, result: PolarWebhookProcessResult) {
    logger.info(
      {
        webhookId,
        eventType,
        applied: result.applied,
        ...(result.reason ? { reason: result.reason } : {}),
      },
      'Processed Polar webhook event'
    )
  }

  #deriveWebhookKeys(secret: string): Buffer[] {
    const keys: Buffer[] = []
    const stripped = secret.replace(/^(?:whsec_|polar_whs_)/, '')
    const decoded = Buffer.from(stripped, 'base64')
    if (
      decoded.length > 0 &&
      decoded.toString('base64').replace(/=+$/, '') === stripped.replace(/=+$/, '')
    ) {
      keys.push(decoded)
    }
    // Support legacy Polar webhook secrets whose HMAC key is the raw UTF-8 string
    keys.push(Buffer.from(secret, 'utf8'))
    return keys
  }

  #isDuplicateWebhookConstraintError(error: unknown): boolean {
    if (!error || typeof error !== 'object') return false
    const { code, constraint, message } = error as {
      code?: unknown
      constraint?: unknown
      message?: unknown
    }
    if (code !== 'SQLITE_CONSTRAINT_UNIQUE') return false
    return (
      constraint === 'billing_webhook_events_provider_event_unique' ||
      String(message ?? '').includes('billing_webhook_events')
    )
  }

  async #resolveUserId(
    payload: {
      customer_id?: string | null
      customer?: { id?: string | null; external_id?: string | null } | null
    },
    trx: TransactionClientContract,
    options: { subscriptionId?: string | null; orderId?: string | null } = {}
  ): Promise<number | null> {
    const externalId = payload.customer?.external_id?.trim()
    if (externalId && POSITIVE_INTEGER_PATTERN.test(externalId)) {
      const user = await User.query({ client: trx })
        .where('id', Number.parseInt(externalId, 10))
        .select('id')
        .first()
      if (user) return user.id
    }

    const lookups: Array<[string, string | null | undefined]> = [
      ['providerSubscriptionId', options.subscriptionId],
      ['providerOrderId', options.orderId],
      ['providerCustomerId', payload.customer_id ?? payload.customer?.id],
    ]
    for (const [column, value] of lookups) {
      if (!value) continue
      const match = await UserEntitlement.query({ client: trx })
        .where(column, value)
        .select('userId')
        .first()
      if (match) return match.userId
    }
    return null
  }

  #parseEventTimestamp(raw: string | undefined): DateTime | null {
    if (!raw) return null
    const parsed = DateTime.fromISO(raw, { zone: 'utc' })
    return parsed.isValid ? parsed : null
  }

  #isOlderThanLastWebhook(
    existing: UserEntitlement | null,
    eventTimestamp: DateTime | null
  ): boolean {
    return Boolean(
      eventTimestamp && existing?.lastWebhookEventAt && eventTimestamp < existing.lastWebhookEventAt
    )
  }

  #advanceLastWebhookEventAt(entitlement: UserEntitlement, eventTimestamp: DateTime | null) {
    if (!eventTimestamp) return
    if (entitlement.lastWebhookEventAt && eventTimestamp <= entitlement.lastWebhookEventAt) return
    entitlement.lastWebhookEventAt = eventTimestamp
  }

  async #saveLifetimeEntitlement(
    existing: UserEntitlement | null,
    userId: number,
    order: PolarOrderPayload,
    status: EntitlementStatus,
    eventTimestamp: DateTime | null,
    trx: TransactionClientContract
  ) {
    const wasLifetime = existing?.billingKind === BillingKind.LIFETIME
    const entitlement = existing ?? new UserEntitlement()
    if (!existing) entitlement.useTransaction(trx)

    Object.assign(entitlement, {
      userId,
      plan: UserPlan.PRO,
      billingKind: BillingKind.LIFETIME,
      status,
      provider: billingConfig.provider,
      providerCustomerId:
        order.customer_id ?? order.customer?.id ?? entitlement.providerCustomerId ?? null,
      providerOrderId: order.id,
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
    })

    if (wasLifetime) {
      this.#advanceLastWebhookEventAt(entitlement, eventTimestamp)
    } else {
      entitlement.lastWebhookEventAt = eventTimestamp
    }
    await entitlement.save()
  }

  async #applyOrderPaid(
    order: PolarOrderPayload,
    eventTimestamp: DateTime | null,
    trx: TransactionClientContract
  ): Promise<PolarWebhookProcessResult> {
    const onceProductId = billingConfig.products.once
    if (!onceProductId || order.product_id !== onceProductId) {
      return { applied: false, reason: 'ignored_product' }
    }

    const userId = await this.#resolveUserId(order, trx, { orderId: order.id })
    if (!userId) {
      logger.warn({ orderId: order.id }, 'Ignoring Polar order.paid for unknown user')
      return { applied: false, reason: 'unknown_user' }
    }

    const existing = await UserEntitlement.forUser(userId, trx)
    if (
      existing?.providerOrderId === order.id &&
      (existing.status === EntitlementStatus.EXPIRED ||
        existing.billingKind !== BillingKind.LIFETIME)
    ) {
      logger.info(
        {
          userId,
          orderId: order.id,
          billingKind: existing.billingKind,
          status: existing.status,
        },
        'Ignoring Polar order.paid for an already refunded order'
      )
      return { applied: false, reason: 'stale_event' }
    }

    if (
      existing?.billingKind === BillingKind.LIFETIME &&
      this.#isOlderThanLastWebhook(existing, eventTimestamp)
    ) {
      logger.info(
        {
          userId,
          orderId: order.id,
          eventType: 'order.paid',
          eventTimestamp: eventTimestamp?.toISO(),
          lastWebhookEventAt: existing.lastWebhookEventAt?.toISO(),
        },
        'Ignoring stale Polar order webhook older than last applied event'
      )
      return { applied: false, reason: 'stale_event' }
    }

    const wasPro = existing?.hasActivePro() ?? false
    await this.#saveLifetimeEntitlement(
      existing,
      userId,
      order,
      EntitlementStatus.ACTIVE,
      eventTimestamp,
      trx
    )

    if (!wasPro) {
      this.#scheduleAnalytics(trx, userId, 'plan_upgraded', {
        billing_kind: BillingKindSlug[BillingKind.LIFETIME],
        event_type: 'order.paid',
      })
    }
    return { applied: true }
  }

  async #applyOrderRefunded(
    order: PolarOrderPayload,
    eventTimestamp: DateTime | null,
    trx: TransactionClientContract
  ): Promise<PolarWebhookProcessResult> {
    if (order.status !== 'refunded') return { applied: false, reason: 'ignored_event' }

    const onceProductId = billingConfig.products.once
    if (order.product_id && (!onceProductId || order.product_id !== onceProductId)) {
      return { applied: false, reason: 'ignored_product' }
    }

    const userId = await this.#resolveUserId(order, trx, { orderId: order.id })
    if (!userId) {
      logger.warn({ orderId: order.id }, 'Ignoring Polar order.refunded for unknown user')
      return { applied: false, reason: 'unknown_user' }
    }

    const existing = await UserEntitlement.forUser(userId, trx)
    if (existing?.billingKind === BillingKind.LIFETIME && existing.providerOrderId === order.id) {
      const wasPro = existing.hasActivePro()
      existing.status = EntitlementStatus.EXPIRED
      this.#advanceLastWebhookEventAt(existing, eventTimestamp)
      await existing.save()

      if (wasPro) {
        this.#scheduleAnalytics(trx, userId, 'plan_revoked', {
          billing_kind: BillingKindSlug[BillingKind.LIFETIME],
          event_type: 'order.refunded',
        })
      }
      return { applied: true }
    }

    if (!onceProductId || order.product_id !== onceProductId) {
      return { applied: false, reason: 'ignored_product' }
    }
    if (existing?.billingKind === BillingKind.LIFETIME && existing.hasActivePro()) {
      return { applied: false, reason: 'ignored_event' }
    }

    if (
      existing?.billingKind === BillingKind.LIFETIME &&
      this.#isOlderThanLastWebhook(existing, eventTimestamp)
    ) {
      logger.info(
        {
          userId,
          orderId: order.id,
          eventType: 'order.refunded',
          eventTimestamp: eventTimestamp?.toISO(),
          lastWebhookEventAt: existing.lastWebhookEventAt?.toISO(),
        },
        'Ignoring stale Polar order.refunded webhook older than last applied event'
      )
      return { applied: false, reason: 'stale_event' }
    }

    // Preserve an active Annual subscription when an out-of-order Lifetime refund
    // arrives before order.paid, recording only providerOrderId without touching
    // the Annual stream's lastWebhookEventAt.
    if (existing?.hasActivePro()) {
      if (existing.providerOrderId === order.id) return { applied: false, reason: 'ignored_event' }
      existing.providerOrderId = order.id
      existing.providerCustomerId =
        order.customer_id ?? order.customer?.id ?? existing.providerCustomerId ?? null
      await existing.save()
      return { applied: true }
    }

    await this.#saveLifetimeEntitlement(
      existing,
      userId,
      order,
      EntitlementStatus.EXPIRED,
      eventTimestamp,
      trx
    )
    return { applied: true }
  }

  async #applySubscriptionEvent(
    eventType: PolarSubscriptionEventType,
    subscription: PolarSubscriptionPayload,
    eventTimestamp: DateTime | null,
    trx: TransactionClientContract
  ): Promise<PolarWebhookProcessResult> {
    const annualProductId = billingConfig.products.annual
    if (!annualProductId || subscription.product_id !== annualProductId) {
      return { applied: false, reason: 'ignored_product' }
    }

    const userId = await this.#resolveUserId(subscription, trx, {
      subscriptionId: subscription.id,
    })
    if (!userId) {
      logger.warn(
        { subscriptionId: subscription.id, eventType },
        'Ignoring Polar subscription event for unknown user'
      )
      return { applied: false, reason: 'unknown_user' }
    }

    const existing = await UserEntitlement.forUser(userId, trx)
    if (existing?.billingKind === BillingKind.LIFETIME && existing.hasActivePro()) {
      return { applied: false, reason: 'protected_lifetime' }
    }

    if (
      eventType !== 'subscription.active' &&
      eventType !== 'subscription.uncanceled' &&
      existing?.providerSubscriptionId &&
      existing.providerSubscriptionId !== subscription.id &&
      existing.hasActivePro()
    ) {
      return { applied: false, reason: 'ignored_event' }
    }

    if (this.#isOlderThanLastWebhook(existing, eventTimestamp)) {
      logger.info(
        {
          userId,
          subscriptionId: subscription.id,
          eventType,
          eventTimestamp: eventTimestamp?.toISO(),
          lastWebhookEventAt: existing?.lastWebhookEventAt?.toISO(),
        },
        'Ignoring stale Polar subscription webhook older than last applied event'
      )
      return { applied: false, reason: 'stale_event' }
    }

    const wasPro = existing?.hasActivePro() ?? false
    const entitlement = existing ?? new UserEntitlement()
    const parsedPeriodEnd = subscription.current_period_end
      ? DateTime.fromISO(subscription.current_period_end)
      : null

    entitlement.useTransaction(trx)
    Object.assign(entitlement, {
      userId,
      plan: UserPlan.PRO,
      billingKind: BillingKind.ANNUAL,
      status: this.#resolveSubscriptionStatus(eventType, subscription.status, entitlement),
      provider: billingConfig.provider,
      providerCustomerId:
        subscription.customer_id ??
        subscription.customer?.id ??
        entitlement.providerCustomerId ??
        null,
      providerSubscriptionId: subscription.id,
      currentPeriodEnd: parsedPeriodEnd?.isValid
        ? parsedPeriodEnd
        : (entitlement.currentPeriodEnd ?? null),
      cancelAtPeriodEnd:
        eventType === 'subscription.canceled'
          ? true
          : eventType === 'subscription.revoked' || eventType === 'subscription.uncanceled'
            ? false
            : Boolean(subscription.cancel_at_period_end),
    })
    this.#advanceLastWebhookEventAt(entitlement, eventTimestamp)
    await entitlement.save()

    const isNowPro = entitlement.hasActivePro()
    if (wasPro !== isNowPro) {
      this.#scheduleAnalytics(trx, userId, isNowPro ? 'plan_upgraded' : 'plan_revoked', {
        billing_kind: BillingKindSlug[BillingKind.ANNUAL],
        event_type: eventType,
      })
    }
    return { applied: true }
  }

  #resolveSubscriptionStatus(
    eventType: PolarSubscriptionEventType,
    remoteStatus: string | null | undefined,
    existing: UserEntitlement
  ): EntitlementStatus {
    return (
      SUBSCRIPTION_EVENT_STATUS.get(eventType) ??
      (remoteStatus ? REMOTE_SUBSCRIPTION_STATUS.get(remoteStatus) : undefined) ??
      (existing.$isPersisted ? existing.status : EntitlementStatus.EXPIRED)
    )
  }

  #scheduleAnalytics(
    trx: TransactionClientContract,
    userId: number,
    event: 'plan_upgraded' | 'plan_revoked',
    properties: { billing_kind: string; event_type: string }
  ) {
    trx.after('commit', async () => {
      try {
        const posthog = await app.container.make('posthog')
        posthog?.capture({
          distinctId: String(userId),
          event,
          properties: { app: 'fanzines', surface: 'server', ...properties },
        })
      } catch (error) {
        logger.error({ err: error, event, userId }, 'failed to capture billing analytics event')
      }
    })
  }
}
