import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { urlFor } from '@adonisjs/core/services/url_builder'
import limiter from '@adonisjs/limiter/services/main'
import billingConfig from '#config/billing'
import UserEntitlement from '#models/user_entitlement'
import PolarGatewayService from '#services/polar_gateway_service'
import { BillingKind } from '#values/billing_kind'
import { EntitlementStatus } from '#values/entitlement_status'
import { UserPlan } from '#values/user_plan'
import {
  extractInertiaPageFromHtml,
  grantCanceledAnnualInGracePeriod,
  grantProAnnual,
  grantProLifetime,
  useTestProPricing,
} from '#tests/helpers/entitlement_fixtures'
import { FakePolarGatewayService, signPolarWebhookRequest } from '#tests/helpers/fake_polar_gateway'
import { useFakePostHog } from '#tests/helpers/fake_posthog'
import type { ZinesIndexTestProps } from '#tests/helpers/types'
import { signInTestUser } from '#tests/helpers/zine_fixtures'

const baseOrigin = `http://${process.env.HOST ?? '127.0.0.1'}:${process.env.PORT}`

test.group('Polar.sh checkouts and customer portal', (group) => {
  group.setup(useTestProPricing)
  const annual = { plan: 'annual', expectedPrice: { currency: 'USD', amount: 999 } }
  const lifetime = { plan: 'once', expectedPrice: { currency: 'USD', amount: 2999 } }
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => () => limiter.clear(['memory']))
  group.each.setup(() => {
    const originalOnceProduct = billingConfig.products.once
    const originalAnnualProduct = billingConfig.products.annual
    return () => {
      billingConfig.products.once = originalOnceProduct
      billingConfig.products.annual = originalAnnualProduct
    }
  })

  test('redirects guests away from {label}')
    .with([
      {
        label: 'billing checkout',
        route: 'billing_checkouts.store' as const,
        body: JSON.stringify(annual),
      },
      {
        label: 'billing portal',
        route: 'billing_portal_sessions.store' as const,
        body: undefined,
      },
    ])
    .run(async ({ assert }, row) => {
      const guestRes = await fetch(`${baseOrigin}${urlFor('localized.home', { locale: 'en' })}`)
      const cookieJar = new Map<string, string>()
      for (const raw of guestRes.headers.getSetCookie()) {
        const [pair] = raw.split(';')
        const eq = pair.indexOf('=')
        if (eq > 0) {
          cookieJar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim())
        }
      }
      const xsrf = cookieJar.get('XSRF-TOKEN')
      const guestHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        'Cookie': [...cookieJar.entries()].map(([k, v]) => `${k}=${v}`).join('; '),
        ...(xsrf ? { 'X-XSRF-TOKEN': decodeURIComponent(xsrf) } : {}),
      }

      const res = await fetch(`${baseOrigin}${urlFor.post(row.route).url}`, {
        method: 'POST',
        headers: guestHeaders,
        ...(row.body ? { body: row.body } : {}),
        redirect: 'manual',
      })

      assert.equal(res.status, 302)
      assert.include(res.headers.get('location') ?? '', '/login')
    })

  test('creates an annual Polar checkout session and returns an Inertia external location', async ({
    assert,
    swap,
  }) => {
    const fakeGateway = new FakePolarGatewayService()
    // Swap wraps the external Polar HTTP API
    swap(PolarGatewayService, fakeGateway)
    const fakePostHog = useFakePostHog()
    const { user, headers } = await signInTestUser(baseOrigin, 'checkout-annual@example.com')
    fakePostHog.events = []

    const res = await fetch(`${baseOrigin}${urlFor.post('billing_checkouts.store').url}`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json', 'X-Inertia': 'true' },
      body: JSON.stringify(annual),
      redirect: 'manual',
    })

    assert.equal(res.status, 409)
    assert.lengthOf(fakeGateway.checkouts, 1)
    assert.equal(res.headers.get('x-inertia-location'), fakeGateway.checkouts[0].response.url)
    assert.equal(fakeGateway.checkouts[0].request.userId, user.id)
    assert.equal(fakeGateway.checkouts[0].request.productId, billingConfig.products.annual)
    assert.include(fakeGateway.checkouts[0].request.successUrl, '/zines?checkout=success')
    assert.isTrue(
      fakePostHog.events.some(
        (event) => event.event === 'checkout_started' && event.properties?.plan === 'annual'
      )
    )
  })

  test(
    'forwards BCP 47 locale "{polarLocale}" and localized successUrl for "{routeLocale}" checkout'
  )
    .with([
      { routeLocale: 'es' as const, polarLocale: 'es', expectedPath: '/zines?checkout=success' },
      {
        routeLocale: 'pt-br' as const,
        polarLocale: 'pt-BR',
        expectedPath: '/pt-br/zines?checkout=success',
      },
    ])
    .run(async ({ assert, swap }, row) => {
      const fakeGateway = new FakePolarGatewayService()
      // Swap wraps the external Polar HTTP API
      swap(PolarGatewayService, fakeGateway)
      const { headers } = await signInTestUser(
        baseOrigin,
        `checkout-${row.routeLocale}@example.com`
      )
      const checkoutPath =
        row.routeLocale === 'es'
          ? urlFor.post('billing_checkouts.store').url
          : urlFor.post('localized.billing_checkouts.store', { locale: row.routeLocale }).url

      const res = await fetch(`${baseOrigin}${checkoutPath}`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json', 'X-Inertia': 'true' },
        body: JSON.stringify(lifetime),
        redirect: 'manual',
      })

      assert.equal(res.status, 409)
      assert.lengthOf(fakeGateway.checkouts, 1)
      assert.equal(fakeGateway.checkouts[0].request.locale, row.polarLocale)
      assert.isTrue(fakeGateway.checkouts[0].request.successUrl.endsWith(row.expectedPath))
    })

  test('allows an active Annual subscriber to check out the Lifetime unlock', async ({
    assert,
    swap,
  }) => {
    const fakeGateway = new FakePolarGatewayService()
    // Swap wraps the external Polar HTTP API
    swap(PolarGatewayService, fakeGateway)
    const { user, headers } = await signInTestUser(baseOrigin, 'annual-to-once@example.com')
    await grantProAnnual(user)

    const res = await fetch(`${baseOrigin}${urlFor.post('billing_checkouts.store').url}`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json', 'X-Inertia': 'true' },
      body: JSON.stringify(lifetime),
      redirect: 'manual',
    })

    assert.equal(res.status, 409)
    assert.lengthOf(fakeGateway.checkouts, 1)
    assert.equal(fakeGateway.checkouts[0].request.productId, billingConfig.products.once)
  })

  test('prevents an active Annual subscriber from buying Annual again', async ({
    assert,
    swap,
  }) => {
    const fakeGateway = new FakePolarGatewayService()
    // Swap wraps the external Polar HTTP API
    swap(PolarGatewayService, fakeGateway)
    const { user, headers } = await signInTestUser(baseOrigin, 'dup-annual@example.com')
    await grantProAnnual(user)

    const res = await fetch(`${baseOrigin}${urlFor.post('billing_checkouts.store').url}`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(annual),
      redirect: 'manual',
    })

    assert.equal(res.status, 302)
    assert.lengthOf(fakeGateway.checkouts, 0)
  })

  test('prevents an active Lifetime holder from buying any plan again', async ({
    assert,
    swap,
  }) => {
    const fakeGateway = new FakePolarGatewayService()
    // Swap wraps the external Polar HTTP API
    swap(PolarGatewayService, fakeGateway)
    const { user, headers } = await signInTestUser(baseOrigin, 'dup-lifetime@example.com')
    await grantProLifetime(user)

    const res = await fetch(`${baseOrigin}${urlFor.post('billing_checkouts.store').url}`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(lifetime),
      redirect: 'manual',
    })

    assert.equal(res.status, 302)
    assert.lengthOf(fakeGateway.checkouts, 0)
  })

  test('returns 503 JSON with localized message when the Polar checkout API is unavailable', async ({
    assert,
    swap,
  }) => {
    const fakeGateway = new FakePolarGatewayService()
    fakeGateway.shouldFail = true
    // Swap wraps the external Polar HTTP API
    swap(PolarGatewayService, fakeGateway)
    const { headers } = await signInTestUser(baseOrigin, 'gateway-down@example.com')

    const res = await fetch(`${baseOrigin}${urlFor.post('billing_checkouts.store').url}`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(lifetime),
    })

    assert.equal(res.status, 503)
    const body = (await res.json()) as { code: string; message: string }
    assert.equal(body.code, 'E_BILLING_UNAVAILABLE')
    assert.notInclude(body.message.toLowerCase(), 'polar')
    assert.notInclude(body.message.toLowerCase(), 'configured')
  })

  test('does not expose internal configuration details when a Polar product ID is unset', async ({
    assert,
  }) => {
    billingConfig.products.once = undefined
    const { headers } = await signInTestUser(baseOrigin, 'missing-product@example.com')

    const res = await fetch(
      `${baseOrigin}${urlFor.post('localized.billing_checkouts.store', { locale: 'en' }).url}`,
      {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(lifetime),
      }
    )

    assert.equal(res.status, 503)
    const body = (await res.json()) as { code: string; message: string }
    assert.equal(body.code, 'E_BILLING_UNAVAILABLE')
    assert.notInclude(body.message.toLowerCase(), 'polar')
    assert.notInclude(body.message.toLowerCase(), 'configured')
  })

  test('flashes a localized error and redirects back for Inertia checkout outages', async ({
    assert,
    swap,
  }) => {
    const fakeGateway = new FakePolarGatewayService()
    fakeGateway.shouldFail = true
    // Swap wraps the external Polar HTTP API
    swap(PolarGatewayService, fakeGateway)
    const { headers } = await signInTestUser(baseOrigin, 'inertia-down@example.com')
    const referer = `${baseOrigin}${urlFor('localized.zines.index', { locale: 'en' })}`

    const res = await fetch(
      `${baseOrigin}${urlFor.post('localized.billing_checkouts.store', { locale: 'en' }).url}`,
      {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
          'X-Inertia': 'true',
          'Referer': referer,
        },
        body: JSON.stringify(annual),
        redirect: 'manual',
      }
    )

    assert.equal(res.status, 302)
    assert.equal(res.headers.get('location'), referer)

    const updatedCookies = new Map(
      headers.Cookie.split('; ').map((pair) => {
        const eq = pair.indexOf('=')
        return [pair.slice(0, eq), pair.slice(eq + 1)] as const
      })
    )
    for (const raw of res.headers.getSetCookie()) {
      const [pair] = raw.split(';')
      const eq = pair.indexOf('=')
      if (eq > 0) {
        updatedCookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim())
      }
    }

    const followRes = await fetch(referer, {
      headers: {
        Cookie: [...updatedCookies.entries()].map(([k, v]) => `${k}=${v}`).join('; '),
        Accept: 'text/html',
      },
    })
    assert.equal(followRes.status, 200)
    const page = extractInertiaPageFromHtml<ZinesIndexTestProps>(await followRes.text())
    assert.equal(
      page.flash?.error,
      'Billing is temporarily unavailable. Please try again in a moment.'
    )
  })

  test('redirects back without calling Polar when a free user opens the billing portal', async ({
    assert,
    swap,
  }) => {
    const fakeGateway = new FakePolarGatewayService()
    // Swap wraps the external Polar HTTP API
    swap(PolarGatewayService, fakeGateway)
    const { headers } = await signInTestUser(baseOrigin, 'portal-free@example.com')

    const res = await fetch(`${baseOrigin}${urlFor.post('billing_portal_sessions.store').url}`, {
      method: 'POST',
      headers,
      redirect: 'manual',
    })

    assert.equal(res.status, 302)
    assert.lengthOf(fakeGateway.portalSessions, 0)
  })

  test('creates a Polar customer portal session for a Polar subscriber', async ({
    assert,
    swap,
  }) => {
    const fakeGateway = new FakePolarGatewayService()
    // Swap wraps the external Polar HTTP API
    swap(PolarGatewayService, fakeGateway)
    const { user, headers } = await signInTestUser(baseOrigin, 'portal-pro@example.com')
    await grantProAnnual(user)

    const res = await fetch(`${baseOrigin}${urlFor.post('billing_portal_sessions.store').url}`, {
      method: 'POST',
      headers: { ...headers, 'X-Inertia': 'true' },
      redirect: 'manual',
    })

    assert.equal(res.status, 409)
    assert.lengthOf(fakeGateway.portalSessions, 1)
    assert.equal(fakeGateway.portalSessions[0].request.externalCustomerId, String(user.id))
    assert.equal(
      res.headers.get('x-inertia-location'),
      fakeGateway.portalSessions[0].response.customerPortalUrl
    )
  })

  test('forwards BCP 47 locale "{polarLocale}" and localized returnUrl for "{routeLocale}" portal')
    .with([
      { routeLocale: 'es' as const, polarLocale: 'es', expectedPath: '/zines' },
      { routeLocale: 'pt-br' as const, polarLocale: 'pt-BR', expectedPath: '/pt-br/zines' },
    ])
    .run(async ({ assert, swap }, row) => {
      const fakeGateway = new FakePolarGatewayService()
      // Swap wraps the external Polar HTTP API
      swap(PolarGatewayService, fakeGateway)
      const { user, headers } = await signInTestUser(
        baseOrigin,
        `portal-${row.routeLocale}@example.com`
      )
      await grantProAnnual(user)
      const portalPath =
        row.routeLocale === 'es'
          ? urlFor.post('billing_portal_sessions.store').url
          : urlFor.post('localized.billing_portal_sessions.store', { locale: row.routeLocale }).url

      const res = await fetch(`${baseOrigin}${portalPath}`, {
        method: 'POST',
        headers: { ...headers, 'X-Inertia': 'true' },
        redirect: 'manual',
      })

      assert.equal(res.status, 409)
      assert.lengthOf(fakeGateway.portalSessions, 1)
      assert.equal(fakeGateway.portalSessions[0].request.locale, row.polarLocale)
      assert.isTrue(fakeGateway.portalSessions[0].request.returnUrl.endsWith(row.expectedPath))
    })
})

test.group('Polar.sh webhooks and entitlement sync', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => () => limiter.clear(['memory']))
  group.each.setup(() => {
    const originalWebhookSecret = billingConfig.webhookSecret
    return () => {
      billingConfig.webhookSecret = originalWebhookSecret
    }
  })

  test('rejects unsigned webhook requests with 403 without CSRF blocking', async ({ assert }) => {
    const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'order.paid', data: {} }),
    })

    assert.equal(res.status, 403)
    const body = (await res.json()) as { code: string; message: string }
    assert.equal(body.code, 'E_INVALID_WEBHOOK_SIGNATURE')
    assert.equal(body.message, 'Invalid webhook signature')
  })

  test('returns a generic 403 message when POLAR_WEBHOOK_SECRET is not configured', async ({
    assert,
  }) => {
    billingConfig.webhookSecret = undefined

    const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'order.paid', data: {} }),
    })

    assert.equal(res.status, 403)
    const body = (await res.json()) as { code: string; message: string }
    assert.equal(body.code, 'E_INVALID_WEBHOOK_SIGNATURE')
    assert.equal(body.message, 'Invalid webhook signature')
    assert.notInclude(body.message.toLowerCase(), 'configured')
  })

  test('rejects tampered webhook payloads with 403', async ({ assert }) => {
    const originalBody = JSON.stringify({ type: 'order.paid', data: { id: 'ord_1' } })
    const headers = signPolarWebhookRequest(originalBody)

    const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ type: 'order.paid', data: { id: 'ord_tampered' } }),
    })

    assert.equal(res.status, 403)
  })

  test('rejects webhook signatures older than the 5-minute replay window', async ({ assert }) => {
    const rawBody = JSON.stringify({ type: 'order.paid', data: { id: 'ord_stale' } })
    const staleTimestamp = Math.floor(Date.now() / 1000) - 600
    const headers = signPolarWebhookRequest(rawBody, { timestampSeconds: staleTimestamp })

    const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers,
      body: rawBody,
    })

    assert.equal(res.status, 403)
  })

  test('rejects signed webhook envelopes whose data field is an array', async ({ assert }) => {
    const rawBody = JSON.stringify({ type: 'order.paid', data: ['not', 'an', 'object'] })

    const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(rawBody),
      body: rawBody,
    })

    assert.equal(res.status, 403)
    const body = (await res.json()) as { code: string; message: string }
    assert.equal(body.code, 'E_INVALID_WEBHOOK_SIGNATURE')
    assert.equal(body.message, 'Invalid webhook signature')
  })

  test('ignores signed webhook payloads with invalid {label} field types without 500 or DB writes')
    .with([
      {
        label: 'order.paid',
        payload: {
          type: 'order.paid',
          data: { id: 12345, product_id: 'prod_once', customer: { external_id: 99 } },
        },
      },
      {
        label: 'subscription.active',
        payload: {
          type: 'subscription.active',
          data: {
            id: 'sub_bad_type',
            product_id: 'prod_annual',
            cancel_at_period_end: 'not-a-boolean',
          },
        },
      },
    ])
    .run(async ({ assert, db }, row) => {
      const rawBody = JSON.stringify(row.payload)

      const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
        method: 'POST',
        headers: signPolarWebhookRequest(rawBody),
        body: rawBody,
      })

      assert.equal(res.status, 202)
      assert.deepEqual(await res.json(), { received: true, applied: false })
      await db.assertCount('billing_webhook_events', 0)
      await db.assertCount('user_entitlements', 0)
    })

  test('grants Lifetime Pro on signed order.paid for the one-time product and unlocks Pro quota', async ({
    assert,
  }) => {
    const fakePostHog = useFakePostHog()
    const { user, headers: userHeaders } = await signInTestUser(
      baseOrigin,
      'once-buyer@example.com'
    )
    fakePostHog.events = []

    const rawBody = JSON.stringify({
      type: 'order.paid',
      data: {
        id: 'ord_lifetime_1',
        status: 'paid',
        billing_reason: 'purchase',
        customer_id: 'cst_lifetime_1',
        product_id: billingConfig.products.once,
        subscription_id: null,
        customer: {
          id: 'cst_lifetime_1',
          email: user.email,
          external_id: String(user.id),
        },
      },
    })

    const webhookRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(rawBody),
      body: rawBody,
    })

    assert.equal(webhookRes.status, 202)
    assert.deepEqual(await webhookRes.json(), { received: true, applied: true })

    const indexRes = await fetch(
      `${baseOrigin}${urlFor('localized.zines.index', { locale: 'en' })}`,
      {
        headers: { Cookie: userHeaders.Cookie, Accept: 'text/html' },
      }
    )
    const page = extractInertiaPageFromHtml<ZinesIndexTestProps>(await indexRes.text())
    assert.equal(page.props.plan?.plan, 'pro')
    assert.equal(page.props.plan?.billingKind, 'lifetime')
    assert.isTrue(
      fakePostHog.events.some(
        (event) => event.event === 'plan_upgraded' && event.properties?.billing_kind === 'lifetime'
      )
    )
  })

  test('accepts legacy UTF-8 Polar webhook signatures', async ({ assert }) => {
    const { user } = await signInTestUser(baseOrigin, 'legacy-sig@example.com')
    const rawBody = JSON.stringify({
      type: 'order.paid',
      data: {
        id: 'ord_legacy_1',
        status: 'paid',
        product_id: billingConfig.products.once,
        customer_id: 'cst_legacy_1',
        customer: { external_id: String(user.id) },
      },
    })

    const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(rawBody, { mode: 'legacy' }),
      body: rawBody,
    })

    assert.equal(res.status, 202)
    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.billingKind, BillingKind.LIFETIME)
    assert.isTrue(entitlement?.hasActivePro())
  })

  test('processes duplicate webhook deliveries idempotently without re-applying', async ({
    assert,
    db,
  }) => {
    const fakePostHog = useFakePostHog()
    const { user } = await signInTestUser(baseOrigin, 'idempotent@example.com')
    fakePostHog.events = []

    const rawBody = JSON.stringify({
      type: 'order.paid',
      data: {
        id: 'ord_dup_1',
        status: 'paid',
        product_id: billingConfig.products.once,
        customer_id: 'cst_dup_1',
        customer: { external_id: String(user.id) },
      },
    })
    const webhookHeaders = signPolarWebhookRequest(rawBody, { webhookId: 'msg_same_delivery_1' })

    const firstRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: webhookHeaders,
      body: rawBody,
    })
    const secondRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: webhookHeaders,
      body: rawBody,
    })

    assert.equal(firstRes.status, 202)
    assert.deepEqual(await firstRes.json(), { received: true, applied: true })
    assert.equal(secondRes.status, 202)
    assert.deepEqual(await secondRes.json(), { received: true, applied: false })
    await db.assertCount('billing_webhook_events', 1)
    assert.lengthOf(
      fakePostHog.events.filter((event) => event.event === 'plan_upgraded'),
      1
    )
  })

  test('propagates user_entitlements unique constraint conflicts as 500 instead of swallowing them as duplicates', async ({
    assert,
    db,
  }) => {
    const first = await signInTestUser(baseOrigin, 'owner-order@example.com')
    const second = await signInTestUser(baseOrigin, 'conflict-order@example.com')
    const existing = await grantProLifetime(first.user)
    existing.providerOrderId = 'ord_shared_conflict'
    await existing.save()

    const rawBody = JSON.stringify({
      type: 'order.paid',
      data: {
        id: 'ord_shared_conflict',
        status: 'paid',
        product_id: billingConfig.products.once,
        customer_id: 'cst_conflict_user',
        customer: { external_id: String(second.user.id) },
      },
    })

    const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(rawBody, { webhookId: 'msg_entitlement_conflict_1' }),
      body: rawBody,
    })

    assert.equal(res.status, 500)
    await db.assertCount('billing_webhook_events', 0)
    assert.isNull(await UserEntitlement.forUser(second.user.id))
  })

  test('ignores order.paid for {label}')
    .with([
      { label: 'unknown products', productKey: 'unknown' as const },
      { label: 'annual subscription orders', productKey: 'annual' as const },
    ])
    .run(async ({ assert }, row) => {
      const { user } = await signInTestUser(baseOrigin, `ignored-${row.productKey}@example.com`)
      const productId =
        row.productKey === 'annual' ? billingConfig.products.annual : 'prod_unrelated'
      const rawBody = JSON.stringify({
        type: 'order.paid',
        data: {
          id: `ord_ignore_${row.productKey}`,
          status: 'paid',
          product_id: productId,
          customer: { external_id: String(user.id) },
        },
      })

      const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
        method: 'POST',
        headers: signPolarWebhookRequest(rawBody),
        body: rawBody,
      })

      assert.equal(res.status, 202)
      assert.deepEqual(await res.json(), { received: true, applied: false })
      assert.isNull(await UserEntitlement.forUser(user.id))
    })

  test('grants Annual Pro on subscription.active and records plan_upgraded', async ({ assert }) => {
    const fakePostHog = useFakePostHog()
    const { user } = await signInTestUser(baseOrigin, 'sub-active@example.com')
    fakePostHog.events = []
    const periodEndIso = DateTime.now().plus({ days: 365 }).toISO()!

    const rawBody = JSON.stringify({
      type: 'subscription.active',
      data: {
        id: 'sub_annual_active',
        status: 'active',
        customer_id: 'cst_sub_active',
        product_id: billingConfig.products.annual,
        current_period_end: periodEndIso,
        cancel_at_period_end: false,
        customer: { id: 'cst_sub_active', external_id: String(user.id) },
      },
    })

    const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(rawBody),
      body: rawBody,
    })

    assert.equal(res.status, 202)
    assert.deepEqual(await res.json(), { received: true, applied: true })
    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.plan, UserPlan.PRO)
    assert.equal(entitlement?.billingKind, BillingKind.ANNUAL)
    assert.equal(entitlement?.status, EntitlementStatus.ACTIVE)
    assert.isFalse(entitlement?.cancelAtPeriodEnd)
    assert.isTrue(entitlement?.hasActivePro())
    assert.isTrue(
      fakePostHog.events.some(
        (event) => event.event === 'plan_upgraded' && event.properties?.billing_kind === 'annual'
      )
    )
  })

  test('marks Annual Pro canceled on subscription.canceled while keeping Pro active until period end', async ({
    assert,
  }) => {
    const { user } = await signInTestUser(baseOrigin, 'sub-canceled@example.com')
    const seeded = await grantProAnnual(user)
    seeded.providerSubscriptionId = 'sub_annual_cancel'
    await seeded.save()
    const periodEndIso = DateTime.now().plus({ days: 30 }).toISO()!

    const rawBody = JSON.stringify({
      type: 'subscription.canceled',
      data: {
        id: 'sub_annual_cancel',
        status: 'canceled',
        customer_id: 'cst_sub_cancel',
        product_id: billingConfig.products.annual,
        current_period_end: periodEndIso,
        cancel_at_period_end: true,
        customer: { id: 'cst_sub_cancel', external_id: String(user.id) },
      },
    })

    const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(rawBody),
      body: rawBody,
    })

    assert.equal(res.status, 202)
    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.status, EntitlementStatus.CANCELED)
    assert.isTrue(entitlement?.cancelAtPeriodEnd)
    assert.isTrue(entitlement?.hasActivePro())
  })

  test('restores active status and clears cancelAtPeriodEnd on subscription.uncanceled', async ({
    assert,
  }) => {
    const { user } = await signInTestUser(baseOrigin, 'sub-uncanceled@example.com')
    const seeded = await grantCanceledAnnualInGracePeriod(user)
    seeded.providerSubscriptionId = 'sub_annual_uncancel'
    await seeded.save()
    const periodEndIso = DateTime.now().plus({ days: 30 }).toISO()!

    const rawBody = JSON.stringify({
      type: 'subscription.uncanceled',
      data: {
        id: 'sub_annual_uncancel',
        status: 'active',
        customer_id: 'cst_sub_uncancel',
        product_id: billingConfig.products.annual,
        current_period_end: periodEndIso,
        cancel_at_period_end: false,
        customer: { id: 'cst_sub_uncancel', external_id: String(user.id) },
      },
    })

    const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(rawBody),
      body: rawBody,
    })

    assert.equal(res.status, 202)
    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.status, EntitlementStatus.ACTIVE)
    assert.isFalse(entitlement?.cancelAtPeriodEnd)
    assert.isTrue(entitlement?.hasActivePro())
  })

  test('revokes Annual Pro on subscription.revoked and records plan_revoked', async ({
    assert,
  }) => {
    const fakePostHog = useFakePostHog()
    const { user } = await signInTestUser(baseOrigin, 'sub-revoked@example.com')
    const seeded = await grantProAnnual(user)
    seeded.providerSubscriptionId = 'sub_annual_revoke'
    await seeded.save()
    fakePostHog.events = []

    const rawBody = JSON.stringify({
      type: 'subscription.revoked',
      data: {
        id: 'sub_annual_revoke',
        status: 'revoked',
        customer_id: 'cst_sub_revoke',
        product_id: billingConfig.products.annual,
        current_period_end: DateTime.now().plus({ days: 20 }).toISO()!,
        cancel_at_period_end: false,
        customer: { id: 'cst_sub_revoke', external_id: String(user.id) },
      },
    })

    const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(rawBody),
      body: rawBody,
    })

    assert.equal(res.status, 202)
    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.status, EntitlementStatus.EXPIRED)
    assert.isFalse(entitlement?.hasActivePro())
    assert.isTrue(
      fakePostHog.events.some(
        (event) => event.event === 'plan_revoked' && event.properties?.billing_kind === 'annual'
      )
    )
  })

  test('advances currentPeriodEnd on subscription.updated renewal', async ({ assert }) => {
    const { user } = await signInTestUser(baseOrigin, 'sub-renew@example.com')
    const seeded = await grantProAnnual(user, {
      currentPeriodEnd: DateTime.now().plus({ days: 5 }),
    })
    seeded.providerSubscriptionId = 'sub_annual_renew'
    await seeded.save()
    const renewedEnd = DateTime.now().plus({ days: 370 }).startOf('second')

    const rawBody = JSON.stringify({
      type: 'subscription.updated',
      data: {
        id: 'sub_annual_renew',
        status: 'active',
        customer_id: 'cst_sub_renew',
        product_id: billingConfig.products.annual,
        current_period_end: renewedEnd.toISO(),
        cancel_at_period_end: false,
        customer: { id: 'cst_sub_renew', external_id: String(user.id) },
      },
    })

    const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(rawBody),
      body: rawBody,
    })

    assert.equal(res.status, 202)
    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.status, EntitlementStatus.ACTIVE)
    assert.equal(entitlement?.currentPeriodEnd?.toSeconds(), renewedEnd.toSeconds())
    assert.isTrue(entitlement?.hasActivePro())
  })

  test('maps subscription.updated remoteStatus "{remoteStatus}" to status "{expectedStatus}"')
    .with([
      { remoteStatus: 'trialing', expectedStatus: EntitlementStatus.ACTIVE, expectedPro: true },
      { remoteStatus: 'canceled', expectedStatus: EntitlementStatus.CANCELED, expectedPro: true },
      { remoteStatus: 'revoked', expectedStatus: EntitlementStatus.EXPIRED, expectedPro: false },
      { remoteStatus: 'unpaid', expectedStatus: EntitlementStatus.EXPIRED, expectedPro: false },
      {
        remoteStatus: 'incomplete_expired',
        expectedStatus: EntitlementStatus.EXPIRED,
        expectedPro: false,
      },
    ])
    .run(async ({ assert }, row) => {
      const { user } = await signInTestUser(baseOrigin, `sub-upd-${row.remoteStatus}@example.com`)
      const seeded = await grantProAnnual(user)
      seeded.providerSubscriptionId = `sub_upd_${row.remoteStatus}`
      await seeded.save()

      const rawBody = JSON.stringify({
        type: 'subscription.updated',
        data: {
          id: `sub_upd_${row.remoteStatus}`,
          status: row.remoteStatus,
          customer_id: `cst_${row.remoteStatus}`,
          product_id: billingConfig.products.annual,
          current_period_end: DateTime.now().plus({ days: 60 }).toISO(),
          cancel_at_period_end: row.remoteStatus === 'canceled',
          customer: { id: `cst_${row.remoteStatus}`, external_id: String(user.id) },
        },
      })

      const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
        method: 'POST',
        headers: signPolarWebhookRequest(rawBody),
        body: rawBody,
      })

      assert.equal(res.status, 202)
      const entitlement = await UserEntitlement.forUser(user.id)
      assert.equal(entitlement?.status, row.expectedStatus)
      assert.equal(entitlement?.hasActivePro(), row.expectedPro)
    })

  test(
    'preserves existing status for unknown or inherited subscription.updated status "{remoteStatus}"'
  )
    .with([
      { remoteStatus: 'constructor' },
      { remoteStatus: 'toString' },
      { remoteStatus: 'unknown_status' },
    ])
    .run(async ({ assert }, { remoteStatus }) => {
      const slug = remoteStatus.toLowerCase()
      const { user } = await signInTestUser(baseOrigin, `sub-unk-${slug}@example.com`)
      const seeded = await grantProAnnual(user)
      seeded.status = EntitlementStatus.CANCELED
      seeded.cancelAtPeriodEnd = true
      seeded.providerSubscriptionId = `sub_unk_${slug}`
      await seeded.save()

      const rawBody = JSON.stringify({
        type: 'subscription.updated',
        data: {
          id: `sub_unk_${slug}`,
          status: remoteStatus,
          customer_id: `cst_unk_${slug}`,
          product_id: billingConfig.products.annual,
          current_period_end: DateTime.now().plus({ days: 60 }).toISO(),
          cancel_at_period_end: true,
          customer: { id: `cst_unk_${slug}`, external_id: String(user.id) },
        },
      })

      const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
        method: 'POST',
        headers: signPolarWebhookRequest(rawBody),
        body: rawBody,
      })

      assert.equal(res.status, 202)
      const entitlement = await UserEntitlement.forUser(user.id)
      assert.equal(entitlement?.status, EntitlementStatus.CANCELED)
      assert.isTrue(entitlement?.hasActivePro())
    })

  test('resolves user by providerSubscriptionId when customer.external_id is omitted', async ({
    assert,
  }) => {
    const { user } = await signInTestUser(baseOrigin, 'fallback-sub@example.com')
    const seeded = await grantProAnnual(user)
    seeded.providerSubscriptionId = 'sub_fallback_lookup'
    await seeded.save()

    const rawBody = JSON.stringify({
      type: 'subscription.canceled',
      data: {
        id: 'sub_fallback_lookup',
        status: 'canceled',
        product_id: billingConfig.products.annual,
        current_period_end: DateTime.now().plus({ days: 20 }).toISO(),
        cancel_at_period_end: true,
      },
    })

    const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(rawBody),
      body: rawBody,
    })

    assert.equal(res.status, 202)
    assert.deepEqual(await res.json(), { received: true, applied: true })
    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.status, EntitlementStatus.CANCELED)
    assert.isTrue(entitlement?.cancelAtPeriodEnd)
  })

  test('resolves user by providerOrderId when customer.external_id is omitted', async ({
    assert,
  }) => {
    const { user } = await signInTestUser(baseOrigin, 'fallback-order@example.com')
    const seeded = await grantProLifetime(user)
    seeded.providerOrderId = 'ord_fallback_lookup'
    await seeded.save()

    const rawBody = JSON.stringify({
      type: 'order.refunded',
      data: {
        id: 'ord_fallback_lookup',
        status: 'refunded',
        product_id: billingConfig.products.once,
      },
    })

    const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(rawBody),
      body: rawBody,
    })

    assert.equal(res.status, 202)
    assert.deepEqual(await res.json(), { received: true, applied: true })
    const entitlement = await UserEntitlement.forUser(user.id)
    assert.isFalse(entitlement?.hasActivePro())
  })

  test('resolves user by providerCustomerId when external_id and subscription match are absent', async ({
    assert,
  }) => {
    const { user } = await signInTestUser(baseOrigin, 'fallback-customer@example.com')
    const seeded = await grantProAnnual(user)
    seeded.providerCustomerId = 'cst_fallback_lookup'
    await seeded.save()

    const rawBody = JSON.stringify({
      type: 'subscription.active',
      data: {
        id: 'sub_new_after_customer_lookup',
        status: 'active',
        customer_id: 'cst_fallback_lookup',
        product_id: billingConfig.products.annual,
        current_period_end: DateTime.now().plus({ days: 365 }).toISO(),
        cancel_at_period_end: false,
      },
    })

    const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(rawBody),
      body: rawBody,
    })

    assert.equal(res.status, 202)
    assert.deepEqual(await res.json(), { received: true, applied: true })
    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.providerSubscriptionId, 'sub_new_after_customer_lookup')
    assert.isTrue(entitlement?.hasActivePro())
  })

  test('protects active Lifetime Pro when an older annual subscription is revoked', async ({
    assert,
  }) => {
    const { user } = await signInTestUser(baseOrigin, 'protect-lifetime@example.com')
    await grantProLifetime(user)

    const revokedBody = JSON.stringify({
      type: 'subscription.revoked',
      data: {
        id: 'sub_old_annual',
        status: 'revoked',
        customer_id: 'cst_old',
        product_id: billingConfig.products.annual,
        current_period_end: DateTime.now().plus({ days: 5 }).toISO(),
        cancel_at_period_end: false,
        customer: { external_id: String(user.id) },
      },
    })

    const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(revokedBody),
      body: revokedBody,
    })

    assert.equal(res.status, 202)
    assert.deepEqual(await res.json(), { received: true, applied: false })

    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.billingKind, BillingKind.LIFETIME)
    assert.isTrue(entitlement?.hasActivePro())
  })

  test('ignores revocation from a previous subscription when a newer annual subscription is active', async ({
    assert,
  }) => {
    const { user } = await signInTestUser(baseOrigin, 'stale-sub@example.com')
    const entitlement = await grantProAnnual(user)
    entitlement.providerSubscriptionId = 'sub_newer_active'
    await entitlement.save()

    const oldRevokedBody = JSON.stringify({
      type: 'subscription.revoked',
      data: {
        id: 'sub_older_replaced',
        status: 'revoked',
        customer_id: 'cst_stale',
        product_id: billingConfig.products.annual,
        current_period_end: DateTime.now().plus({ days: 5 }).toISO(),
        cancel_at_period_end: false,
        customer: { external_id: String(user.id) },
      },
    })

    const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(oldRevokedBody),
      body: oldRevokedBody,
    })

    assert.equal(res.status, 202)
    assert.deepEqual(await res.json(), { received: true, applied: false })

    const refreshed = await UserEntitlement.forUser(user.id)
    assert.equal(refreshed?.providerSubscriptionId, 'sub_newer_active')
    assert.isTrue(refreshed?.hasActivePro())
  })

  test('preserves Lifetime Pro on partial order.refunded', async ({ assert }) => {
    const { user } = await signInTestUser(baseOrigin, 'partial-refund@example.com')
    const entitlement = await grantProLifetime(user)
    entitlement.providerOrderId = 'ord_partial_refund_1'
    await entitlement.save()

    const partialBody = JSON.stringify({
      type: 'order.refunded',
      data: {
        id: 'ord_partial_refund_1',
        status: 'partially_refunded',
        product_id: billingConfig.products.once,
        customer: { external_id: String(user.id) },
      },
    })

    const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(partialBody),
      body: partialBody,
    })

    assert.equal(res.status, 202)
    assert.deepEqual(await res.json(), { received: true, applied: false })
    const afterPartial = await UserEntitlement.forUser(user.id)
    assert.isTrue(afterPartial?.hasActivePro())
  })

  test('acknowledges webhooks for unknown users without creating orphan entitlements', async ({
    assert,
    db,
  }) => {
    const rawBody = JSON.stringify({
      type: 'order.paid',
      data: {
        id: 'ord_ghost_user',
        status: 'paid',
        product_id: billingConfig.products.once,
        customer: { external_id: '999999' },
      },
    })

    const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(rawBody),
      body: rawBody,
    })

    assert.equal(res.status, 202)
    assert.deepEqual(await res.json(), { received: true, applied: false })
    await db.assertCount('user_entitlements', 0)
  })

  test('ignores delayed subscription.active arriving after a newer subscription.revoked', async ({
    assert,
    db,
  }) => {
    const fakePostHog = useFakePostHog()
    const { user } = await signInTestUser(baseOrigin, 'stale-after-revoke@example.com')
    const periodEndIso = DateTime.now().plus({ days: 365 }).toISO()!
    const revokedAt = DateTime.utc(2026, 12, 12, 12, 5, 0)
    const olderActiveAt = DateTime.utc(2026, 12, 12, 12, 0, 0)

    const revokedBody = JSON.stringify({
      type: 'subscription.revoked',
      timestamp: revokedAt.toISO(),
      data: {
        id: 'sub_stale_after_revoke',
        status: 'revoked',
        customer_id: 'cst_stale_revoke',
        product_id: billingConfig.products.annual,
        current_period_end: periodEndIso,
        cancel_at_period_end: false,
        customer: { id: 'cst_stale_revoke', external_id: String(user.id) },
      },
    })

    const revokedRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(revokedBody, { webhookId: 'msg_revoke_newer_1' }),
      body: revokedBody,
    })
    assert.equal(revokedRes.status, 202)
    assert.deepEqual(await revokedRes.json(), { received: true, applied: true })

    fakePostHog.events = []

    const staleActiveBody = JSON.stringify({
      type: 'subscription.active',
      timestamp: olderActiveAt.toISO(),
      data: {
        id: 'sub_stale_after_revoke',
        status: 'active',
        customer_id: 'cst_stale_revoke',
        product_id: billingConfig.products.annual,
        current_period_end: periodEndIso,
        cancel_at_period_end: false,
        customer: { id: 'cst_stale_revoke', external_id: String(user.id) },
      },
    })

    const staleRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(staleActiveBody, { webhookId: 'msg_active_older_1' }),
      body: staleActiveBody,
    })

    assert.equal(staleRes.status, 202)
    assert.deepEqual(await staleRes.json(), { received: true, applied: false })

    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.status, EntitlementStatus.EXPIRED)
    assert.isFalse(entitlement?.hasActivePro())
    assert.equal(entitlement?.lastWebhookEventAt?.toSeconds(), revokedAt.toSeconds())
    await db.assertCount('billing_webhook_events', 2)
    assert.isFalse(fakePostHog.events.some((event) => event.event === 'plan_upgraded'))
  })

  test('ignores delayed subscription.active arriving after a newer subscription.canceled', async ({
    assert,
    db,
  }) => {
    const { user } = await signInTestUser(baseOrigin, 'stale-after-cancel@example.com')
    const periodEndIso = DateTime.now().plus({ days: 60 }).toISO()!
    const canceledAt = DateTime.utc(2026, 12, 12, 12, 5, 0)
    const olderActiveAt = DateTime.utc(2026, 12, 12, 12, 0, 0)

    const canceledBody = JSON.stringify({
      type: 'subscription.canceled',
      timestamp: canceledAt.toISO(),
      data: {
        id: 'sub_stale_after_cancel',
        status: 'canceled',
        customer_id: 'cst_stale_cancel',
        product_id: billingConfig.products.annual,
        current_period_end: periodEndIso,
        cancel_at_period_end: true,
        customer: { id: 'cst_stale_cancel', external_id: String(user.id) },
      },
    })

    const canceledRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(canceledBody, { webhookId: 'msg_cancel_newer_1' }),
      body: canceledBody,
    })
    assert.equal(canceledRes.status, 202)
    assert.deepEqual(await canceledRes.json(), { received: true, applied: true })

    const staleActiveBody = JSON.stringify({
      type: 'subscription.active',
      timestamp: olderActiveAt.toISO(),
      data: {
        id: 'sub_stale_after_cancel',
        status: 'active',
        customer_id: 'cst_stale_cancel',
        product_id: billingConfig.products.annual,
        current_period_end: periodEndIso,
        cancel_at_period_end: false,
        customer: { id: 'cst_stale_cancel', external_id: String(user.id) },
      },
    })

    const staleRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(staleActiveBody, { webhookId: 'msg_active_older_2' }),
      body: staleActiveBody,
    })

    assert.equal(staleRes.status, 202)
    assert.deepEqual(await staleRes.json(), { received: true, applied: false })

    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.status, EntitlementStatus.CANCELED)
    assert.isTrue(entitlement?.cancelAtPeriodEnd)
    assert.equal(entitlement?.lastWebhookEventAt?.toSeconds(), canceledAt.toSeconds())
    await db.assertCount('billing_webhook_events', 2)
  })

  test('applies newer subscription.uncanceled after cancellation and advances lastWebhookEventAt', async ({
    assert,
  }) => {
    const { user } = await signInTestUser(baseOrigin, 'newer-uncancel@example.com')
    const periodEndIso = DateTime.now().plus({ days: 60 }).toISO()!
    const canceledAt = DateTime.utc(2026, 12, 12, 12, 5, 0)
    const uncanceledAt = DateTime.utc(2026, 12, 12, 12, 10, 0)

    const canceledBody = JSON.stringify({
      type: 'subscription.canceled',
      timestamp: canceledAt.toISO(),
      data: {
        id: 'sub_newer_uncancel',
        status: 'canceled',
        customer_id: 'cst_newer_uncancel',
        product_id: billingConfig.products.annual,
        current_period_end: periodEndIso,
        cancel_at_period_end: true,
        customer: { id: 'cst_newer_uncancel', external_id: String(user.id) },
      },
    })

    const canceledRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(canceledBody, { webhookId: 'msg_cancel_first_1' }),
      body: canceledBody,
    })
    assert.equal(canceledRes.status, 202)

    const uncanceledBody = JSON.stringify({
      type: 'subscription.uncanceled',
      timestamp: uncanceledAt.toISO(),
      data: {
        id: 'sub_newer_uncancel',
        status: 'active',
        customer_id: 'cst_newer_uncancel',
        product_id: billingConfig.products.annual,
        current_period_end: periodEndIso,
        cancel_at_period_end: false,
        customer: { id: 'cst_newer_uncancel', external_id: String(user.id) },
      },
    })

    const uncanceledRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(uncanceledBody, { webhookId: 'msg_uncancel_newer_1' }),
      body: uncanceledBody,
    })

    assert.equal(uncanceledRes.status, 202)
    assert.deepEqual(await uncanceledRes.json(), { received: true, applied: true })

    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.status, EntitlementStatus.ACTIVE)
    assert.isFalse(entitlement?.cancelAtPeriodEnd)
    assert.isTrue(entitlement?.hasActivePro())
    assert.equal(entitlement?.lastWebhookEventAt?.toSeconds(), uncanceledAt.toSeconds())
  })

  test('applies a same-second subscription transition when event timestamps are equal', async ({
    assert,
  }) => {
    const { user } = await signInTestUser(baseOrigin, 'same-second@example.com')
    const periodEndIso = DateTime.now().plus({ days: 60 }).toISO()!
    const eventTime = DateTime.utc(2026, 12, 12, 12, 5, 0)

    const activeBody = JSON.stringify({
      type: 'subscription.active',
      timestamp: eventTime.toISO(),
      data: {
        id: 'sub_same_second',
        status: 'active',
        customer_id: 'cst_same_second',
        product_id: billingConfig.products.annual,
        current_period_end: periodEndIso,
        cancel_at_period_end: false,
        customer: { id: 'cst_same_second', external_id: String(user.id) },
      },
    })

    const activeRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(activeBody, { webhookId: 'msg_same_sec_active' }),
      body: activeBody,
    })
    assert.equal(activeRes.status, 202)

    const canceledBody = JSON.stringify({
      type: 'subscription.canceled',
      timestamp: eventTime.toISO(),
      data: {
        id: 'sub_same_second',
        status: 'canceled',
        customer_id: 'cst_same_second',
        product_id: billingConfig.products.annual,
        current_period_end: periodEndIso,
        cancel_at_period_end: true,
        customer: { id: 'cst_same_second', external_id: String(user.id) },
      },
    })

    const canceledRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(canceledBody, { webhookId: 'msg_same_sec_canceled' }),
      body: canceledBody,
    })

    assert.equal(canceledRes.status, 202)
    assert.deepEqual(await canceledRes.json(), { received: true, applied: true })

    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.status, EntitlementStatus.CANCELED)
    assert.isTrue(entitlement?.cancelAtPeriodEnd)
    assert.equal(entitlement?.lastWebhookEventAt?.toSeconds(), eventTime.toSeconds())
  })

  test('handles malformed webhook timestamps safely without clearing lastWebhookEventAt', async ({
    assert,
  }) => {
    const { user } = await signInTestUser(baseOrigin, 'bad-timestamp@example.com')
    const periodEndIso = DateTime.now().plus({ days: 60 }).toISO()!
    const activeAt = DateTime.utc(2026, 12, 12, 12, 5, 0)

    const activeBody = JSON.stringify({
      type: 'subscription.active',
      timestamp: activeAt.toISO(),
      data: {
        id: 'sub_bad_timestamp',
        status: 'active',
        customer_id: 'cst_bad_timestamp',
        product_id: billingConfig.products.annual,
        current_period_end: periodEndIso,
        cancel_at_period_end: false,
        customer: { id: 'cst_bad_timestamp', external_id: String(user.id) },
      },
    })

    const activeRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(activeBody, { webhookId: 'msg_valid_ts_1' }),
      body: activeBody,
    })
    assert.equal(activeRes.status, 202)

    const invalidTsBody = JSON.stringify({
      type: 'subscription.canceled',
      timestamp: 'not-a-valid-timestamp',
      data: {
        id: 'sub_bad_timestamp',
        status: 'canceled',
        customer_id: 'cst_bad_timestamp',
        product_id: billingConfig.products.annual,
        current_period_end: periodEndIso,
        cancel_at_period_end: true,
        customer: { id: 'cst_bad_timestamp', external_id: String(user.id) },
      },
    })

    const invalidTsRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(invalidTsBody, { webhookId: 'msg_invalid_ts_1' }),
      body: invalidTsBody,
    })

    assert.equal(invalidTsRes.status, 202)
    assert.deepEqual(await invalidTsRes.json(), { received: true, applied: true })

    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.status, EntitlementStatus.CANCELED)
    assert.isTrue(entitlement?.cancelAtPeriodEnd)
    assert.equal(entitlement?.lastWebhookEventAt?.toSeconds(), activeAt.toSeconds())
  })

  test('ignores delayed subscription.active arriving earlier in the same second after subscription.revoked', async ({
    assert,
    db,
  }) => {
    const fakePostHog = useFakePostHog()
    const { user } = await signInTestUser(baseOrigin, 'subsecond-stale@example.com')
    const periodEndIso = DateTime.now().plus({ days: 365 }).toISO()!
    const revokedAt = DateTime.fromISO('2026-12-12T12:05:00.800Z', { zone: 'utc' })
    const olderActiveAt = DateTime.fromISO('2026-12-12T12:05:00.200Z', { zone: 'utc' })

    const revokedBody = JSON.stringify({
      type: 'subscription.revoked',
      timestamp: revokedAt.toISO(),
      data: {
        id: 'sub_subsecond_stale',
        status: 'revoked',
        customer_id: 'cst_subsecond_stale',
        product_id: billingConfig.products.annual,
        current_period_end: periodEndIso,
        cancel_at_period_end: false,
        customer: { id: 'cst_subsecond_stale', external_id: String(user.id) },
      },
    })

    const revokedRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(revokedBody, { webhookId: 'msg_subsec_revoke_1' }),
      body: revokedBody,
    })
    assert.equal(revokedRes.status, 202)
    assert.deepEqual(await revokedRes.json(), { received: true, applied: true })

    fakePostHog.events = []

    const staleActiveBody = JSON.stringify({
      type: 'subscription.active',
      timestamp: olderActiveAt.toISO(),
      data: {
        id: 'sub_subsecond_stale',
        status: 'active',
        customer_id: 'cst_subsecond_stale',
        product_id: billingConfig.products.annual,
        current_period_end: periodEndIso,
        cancel_at_period_end: false,
        customer: { id: 'cst_subsecond_stale', external_id: String(user.id) },
      },
    })

    const staleRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(staleActiveBody, { webhookId: 'msg_subsec_active_1' }),
      body: staleActiveBody,
    })

    assert.equal(staleRes.status, 202)
    assert.deepEqual(await staleRes.json(), { received: true, applied: false })

    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.status, EntitlementStatus.EXPIRED)
    assert.isFalse(entitlement?.hasActivePro())
    assert.equal(entitlement?.lastWebhookEventAt?.toMillis(), revokedAt.toMillis())
    await db.assertCount('billing_webhook_events', 2)
    assert.isFalse(fakePostHog.events.some((event) => event.event === 'plan_upgraded'))
  })

  test('ignores delayed order.paid arriving after order.refunded for the same Lifetime order', async ({
    assert,
    db,
  }) => {
    const fakePostHog = useFakePostHog()
    const { user } = await signInTestUser(baseOrigin, 'stale-order-after-refund@example.com')
    const paidAt = DateTime.utc(2026, 12, 12, 12, 0, 0)
    const refundedAt = DateTime.utc(2026, 12, 12, 12, 5, 0)

    const paidBody = JSON.stringify({
      type: 'order.paid',
      timestamp: paidAt.toISO(),
      data: {
        id: 'ord_stale_after_refund',
        status: 'paid',
        customer_id: 'cst_stale_order',
        product_id: billingConfig.products.once,
        customer: { id: 'cst_stale_order', external_id: String(user.id) },
      },
    })

    const paidRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(paidBody, { webhookId: 'msg_order_paid_1' }),
      body: paidBody,
    })
    assert.equal(paidRes.status, 202)
    assert.deepEqual(await paidRes.json(), { received: true, applied: true })

    const refundedBody = JSON.stringify({
      type: 'order.refunded',
      timestamp: refundedAt.toISO(),
      data: {
        id: 'ord_stale_after_refund',
        status: 'refunded',
        customer_id: 'cst_stale_order',
        product_id: billingConfig.products.once,
        customer: { id: 'cst_stale_order', external_id: String(user.id) },
      },
    })

    const refundedRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(refundedBody, { webhookId: 'msg_order_refunded_1' }),
      body: refundedBody,
    })
    assert.equal(refundedRes.status, 202)
    assert.deepEqual(await refundedRes.json(), { received: true, applied: true })

    fakePostHog.events = []

    const delayedPaidRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(paidBody, { webhookId: 'msg_order_paid_retry_2' }),
      body: paidBody,
    })

    assert.equal(delayedPaidRes.status, 202)
    assert.deepEqual(await delayedPaidRes.json(), { received: true, applied: false })

    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.billingKind, BillingKind.LIFETIME)
    assert.equal(entitlement?.status, EntitlementStatus.EXPIRED)
    assert.isFalse(entitlement?.hasActivePro())
    assert.equal(entitlement?.lastWebhookEventAt?.toSeconds(), refundedAt.toSeconds())
    await db.assertCount('billing_webhook_events', 3)
    assert.isFalse(fakePostHog.events.some((event) => event.event === 'plan_upgraded'))
  })

  test('does not reactivate a refunded Lifetime order when retried order.paid has no timestamp', async ({
    assert,
  }) => {
    const { user } = await signInTestUser(baseOrigin, 'untimestamped-retry-order@example.com')

    const paidBody = JSON.stringify({
      type: 'order.paid',
      data: {
        id: 'ord_no_ts_refund',
        status: 'paid',
        customer_id: 'cst_no_ts_refund',
        product_id: billingConfig.products.once,
        customer: { id: 'cst_no_ts_refund', external_id: String(user.id) },
      },
    })

    const paidRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(paidBody, { webhookId: 'msg_no_ts_paid_1' }),
      body: paidBody,
    })
    assert.equal(paidRes.status, 202)

    const refundedBody = JSON.stringify({
      type: 'order.refunded',
      data: {
        id: 'ord_no_ts_refund',
        status: 'refunded',
        customer_id: 'cst_no_ts_refund',
        product_id: billingConfig.products.once,
        customer: { id: 'cst_no_ts_refund', external_id: String(user.id) },
      },
    })

    const refundedRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(refundedBody, { webhookId: 'msg_no_ts_refund_1' }),
      body: refundedBody,
    })
    assert.equal(refundedRes.status, 202)

    const retryPaidRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(paidBody, { webhookId: 'msg_no_ts_paid_2' }),
      body: paidBody,
    })

    assert.equal(retryPaidRes.status, 202)
    assert.deepEqual(await retryPaidRes.json(), { received: true, applied: false })

    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.status, EntitlementStatus.EXPIRED)
    assert.isFalse(entitlement?.hasActivePro())
  })

  test('prevents delayed order.paid from granting Lifetime Pro when order.refunded arrives first', async ({
    assert,
    db,
  }) => {
    const fakePostHog = useFakePostHog()
    const { user } = await signInTestUser(baseOrigin, 'refund-before-paid@example.com')
    const paidAt = DateTime.utc(2026, 12, 12, 12, 0, 0)
    const refundedAt = DateTime.utc(2026, 12, 12, 12, 5, 0)
    fakePostHog.events = []

    const refundedBody = JSON.stringify({
      type: 'order.refunded',
      timestamp: refundedAt.toISO(),
      data: {
        id: 'ord_refund_arrives_first',
        status: 'refunded',
        customer_id: 'cst_refund_first',
        product_id: billingConfig.products.once,
        customer: { id: 'cst_refund_first', external_id: String(user.id) },
      },
    })

    const refundedRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(refundedBody, { webhookId: 'msg_out_of_order_refund_1' }),
      body: refundedBody,
    })
    assert.equal(refundedRes.status, 202)
    assert.deepEqual(await refundedRes.json(), { received: true, applied: true })

    const paidBody = JSON.stringify({
      type: 'order.paid',
      timestamp: paidAt.toISO(),
      data: {
        id: 'ord_refund_arrives_first',
        status: 'paid',
        customer_id: 'cst_refund_first',
        product_id: billingConfig.products.once,
        customer: { id: 'cst_refund_first', external_id: String(user.id) },
      },
    })

    const delayedPaidRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(paidBody, { webhookId: 'msg_out_of_order_paid_1' }),
      body: paidBody,
    })

    assert.equal(delayedPaidRes.status, 202)
    assert.deepEqual(await delayedPaidRes.json(), { received: true, applied: false })

    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.billingKind, BillingKind.LIFETIME)
    assert.equal(entitlement?.status, EntitlementStatus.EXPIRED)
    assert.equal(entitlement?.providerOrderId, 'ord_refund_arrives_first')
    assert.equal(entitlement?.lastWebhookEventAt?.toSeconds(), refundedAt.toSeconds())
    assert.isFalse(entitlement?.hasActivePro())
    assert.equal(entitlement?.effectivePlan(), UserPlan.FREE)
    await db.assertCount('billing_webhook_events', 2)
    assert.isFalse(fakePostHog.events.some((event) => event.event === 'plan_upgraded'))
    assert.isFalse(fakePostHog.events.some((event) => event.event === 'plan_revoked'))
  })

  test('grants Lifetime Pro for a newer order after a previous Lifetime order was refunded', async ({
    assert,
  }) => {
    const fakePostHog = useFakePostHog()
    const { user } = await signInTestUser(baseOrigin, 'repurchase-after-refund@example.com')
    const refundedAt = DateTime.utc(2026, 12, 12, 12, 5, 0)
    const repurchasedAt = DateTime.utc(2026, 12, 12, 12, 10, 0)

    const refundedBody = JSON.stringify({
      type: 'order.refunded',
      timestamp: refundedAt.toISO(),
      data: {
        id: 'ord_first_refunded',
        status: 'refunded',
        customer_id: 'cst_repurchase',
        product_id: billingConfig.products.once,
        customer: { id: 'cst_repurchase', external_id: String(user.id) },
      },
    })

    const refundedRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(refundedBody, { webhookId: 'msg_first_refund_1' }),
      body: refundedBody,
    })
    assert.equal(refundedRes.status, 202)
    fakePostHog.events = []

    const newPaidBody = JSON.stringify({
      type: 'order.paid',
      timestamp: repurchasedAt.toISO(),
      data: {
        id: 'ord_second_paid',
        status: 'paid',
        customer_id: 'cst_repurchase',
        product_id: billingConfig.products.once,
        customer: { id: 'cst_repurchase', external_id: String(user.id) },
      },
    })

    const newPaidRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(newPaidBody, { webhookId: 'msg_second_paid_1' }),
      body: newPaidBody,
    })

    assert.equal(newPaidRes.status, 202)
    assert.deepEqual(await newPaidRes.json(), { received: true, applied: true })

    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.billingKind, BillingKind.LIFETIME)
    assert.equal(entitlement?.status, EntitlementStatus.ACTIVE)
    assert.equal(entitlement?.providerOrderId, 'ord_second_paid')
    assert.equal(entitlement?.lastWebhookEventAt?.toSeconds(), repurchasedAt.toSeconds())
    assert.isTrue(entitlement?.hasActivePro())
    assert.isTrue(
      fakePostHog.events.some(
        (event) => event.event === 'plan_upgraded' && event.properties?.billing_kind === 'lifetime'
      )
    )
  })

  test('preserves active Annual Pro when out-of-order Lifetime order.refunded arrives before order.paid', async ({
    assert,
  }) => {
    const fakePostHog = useFakePostHog()
    const { user } = await signInTestUser(baseOrigin, 'annual-out-of-order-refund@example.com')
    const seeded = await grantProAnnual(user)
    seeded.providerSubscriptionId = 'sub_keep_active_annual'
    await seeded.save()
    fakePostHog.events = []

    const paidAt = DateTime.utc(2026, 12, 12, 12, 0, 0)
    const refundedAt = DateTime.utc(2026, 12, 12, 12, 5, 0)

    const refundedBody = JSON.stringify({
      type: 'order.refunded',
      timestamp: refundedAt.toISO(),
      data: {
        id: 'ord_lifetime_refunded_early',
        status: 'refunded',
        customer_id: 'cst_annual_upgrade_refund',
        product_id: billingConfig.products.once,
        customer: { id: 'cst_annual_upgrade_refund', external_id: String(user.id) },
      },
    })

    const refundedRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(refundedBody, { webhookId: 'msg_annual_early_refund_1' }),
      body: refundedBody,
    })
    assert.equal(refundedRes.status, 202)
    assert.deepEqual(await refundedRes.json(), { received: true, applied: true })

    const paidBody = JSON.stringify({
      type: 'order.paid',
      timestamp: paidAt.toISO(),
      data: {
        id: 'ord_lifetime_refunded_early',
        status: 'paid',
        customer_id: 'cst_annual_upgrade_refund',
        product_id: billingConfig.products.once,
        customer: { id: 'cst_annual_upgrade_refund', external_id: String(user.id) },
      },
    })

    const delayedPaidRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(paidBody, { webhookId: 'msg_annual_delayed_paid_1' }),
      body: paidBody,
    })

    assert.equal(delayedPaidRes.status, 202)
    assert.deepEqual(await delayedPaidRes.json(), { received: true, applied: false })

    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.billingKind, BillingKind.ANNUAL)
    assert.equal(entitlement?.status, EntitlementStatus.ACTIVE)
    assert.equal(entitlement?.providerSubscriptionId, 'sub_keep_active_annual')
    assert.equal(entitlement?.providerOrderId, 'ord_lifetime_refunded_early')
    assert.isTrue(entitlement?.hasActivePro())
    assert.isFalse(fakePostHog.events.some((event) => event.event === 'plan_revoked'))
  })

  test('ignores out-of-order order.refunded for non-Lifetime products without creating an entitlement', async ({
    assert,
  }) => {
    const { user } = await signInTestUser(baseOrigin, 'refund-annual-order@example.com')

    const refundedBody = JSON.stringify({
      type: 'order.refunded',
      timestamp: DateTime.utc(2026, 12, 12, 12, 5, 0).toISO(),
      data: {
        id: 'ord_annual_invoice_refund',
        status: 'refunded',
        customer_id: 'cst_annual_invoice',
        product_id: billingConfig.products.annual,
        customer: { id: 'cst_annual_invoice', external_id: String(user.id) },
      },
    })

    const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(refundedBody, { webhookId: 'msg_annual_order_refund_1' }),
      body: refundedBody,
    })

    assert.equal(res.status, 202)
    assert.deepEqual(await res.json(), { received: true, applied: false })
    assert.isNull(await UserEntitlement.forUser(user.id))
  })

  test('applies a delayed Lifetime upgrade order.paid arriving after an Annual subscription.canceled', async ({
    assert,
  }) => {
    const { user } = await signInTestUser(
      baseOrigin,
      'annual-cancel-before-lifetime-paid@example.com'
    )
    const seeded = await grantProAnnual(user)
    seeded.providerSubscriptionId = 'sub_upgrade_cancel_first'
    await seeded.save()

    const paidAt = DateTime.utc(2026, 12, 12, 12, 0, 0)
    const canceledAt = DateTime.utc(2026, 12, 12, 12, 0, 5)

    const canceledBody = JSON.stringify({
      type: 'subscription.canceled',
      timestamp: canceledAt.toISO(),
      data: {
        id: 'sub_upgrade_cancel_first',
        status: 'canceled',
        customer_id: 'cst_upgrade_cancel_first',
        product_id: billingConfig.products.annual,
        current_period_end: DateTime.now().plus({ days: 30 }).toISO(),
        cancel_at_period_end: true,
        customer: { id: 'cst_upgrade_cancel_first', external_id: String(user.id) },
      },
    })

    const canceledRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(canceledBody, { webhookId: 'msg_upgrade_sub_cancel_1' }),
      body: canceledBody,
    })
    assert.equal(canceledRes.status, 202)
    assert.deepEqual(await canceledRes.json(), { received: true, applied: true })

    const paidBody = JSON.stringify({
      type: 'order.paid',
      timestamp: paidAt.toISO(),
      data: {
        id: 'ord_lifetime_upgrade_delayed',
        status: 'paid',
        customer_id: 'cst_upgrade_cancel_first',
        product_id: billingConfig.products.once,
        customer: { id: 'cst_upgrade_cancel_first', external_id: String(user.id) },
      },
    })

    const paidRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(paidBody, { webhookId: 'msg_upgrade_order_paid_1' }),
      body: paidBody,
    })

    assert.equal(paidRes.status, 202)
    assert.deepEqual(await paidRes.json(), { received: true, applied: true })

    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.billingKind, BillingKind.LIFETIME)
    assert.equal(entitlement?.status, EntitlementStatus.ACTIVE)
    assert.equal(entitlement?.providerOrderId, 'ord_lifetime_upgrade_delayed')
    assert.equal(entitlement?.lastWebhookEventAt?.toSeconds(), paidAt.toSeconds())
    assert.isTrue(entitlement?.hasActivePro())
  })

  test('allows delayed Annual subscription.revoked to apply after an out-of-order Lifetime order.refunded', async ({
    assert,
  }) => {
    const { user } = await signInTestUser(
      baseOrigin,
      'annual-revoke-after-lifetime-refund@example.com'
    )
    const seeded = await grantProAnnual(user)
    seeded.providerSubscriptionId = 'sub_revoke_after_tombstone'
    seeded.lastWebhookEventAt = DateTime.utc(2026, 12, 12, 12, 0, 0)
    await seeded.save()

    const paidAt = DateTime.utc(2026, 12, 12, 12, 1, 0)
    const revokedAt = DateTime.utc(2026, 12, 12, 12, 4, 0)
    const refundedAt = DateTime.utc(2026, 12, 12, 12, 5, 0)

    const refundedBody = JSON.stringify({
      type: 'order.refunded',
      timestamp: refundedAt.toISO(),
      data: {
        id: 'ord_tombstone_no_poison',
        status: 'refunded',
        customer_id: 'cst_no_poison',
        product_id: billingConfig.products.once,
        customer: { id: 'cst_no_poison', external_id: String(user.id) },
      },
    })

    const refundedRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(refundedBody, { webhookId: 'msg_tombstone_refund_1' }),
      body: refundedBody,
    })
    assert.equal(refundedRes.status, 202)
    assert.deepEqual(await refundedRes.json(), { received: true, applied: true })

    const revokedBody = JSON.stringify({
      type: 'subscription.revoked',
      timestamp: revokedAt.toISO(),
      data: {
        id: 'sub_revoke_after_tombstone',
        status: 'revoked',
        customer_id: 'cst_no_poison',
        product_id: billingConfig.products.annual,
        current_period_end: DateTime.now().plus({ days: 20 }).toISO(),
        cancel_at_period_end: false,
        customer: { id: 'cst_no_poison', external_id: String(user.id) },
      },
    })

    const revokedRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(revokedBody, { webhookId: 'msg_delayed_sub_revoke_1' }),
      body: revokedBody,
    })
    assert.equal(revokedRes.status, 202)
    assert.deepEqual(await revokedRes.json(), { received: true, applied: true })

    const paidBody = JSON.stringify({
      type: 'order.paid',
      timestamp: paidAt.toISO(),
      data: {
        id: 'ord_tombstone_no_poison',
        status: 'paid',
        customer_id: 'cst_no_poison',
        product_id: billingConfig.products.once,
        customer: { id: 'cst_no_poison', external_id: String(user.id) },
      },
    })

    const delayedPaidRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(paidBody, { webhookId: 'msg_delayed_tombstone_paid_1' }),
      body: paidBody,
    })
    assert.equal(delayedPaidRes.status, 202)
    assert.deepEqual(await delayedPaidRes.json(), { received: true, applied: false })

    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.billingKind, BillingKind.ANNUAL)
    assert.equal(entitlement?.status, EntitlementStatus.EXPIRED)
    assert.equal(entitlement?.providerOrderId, 'ord_tombstone_no_poison')
    assert.isFalse(entitlement?.hasActivePro())
  })

  test('records an out-of-order Lifetime order.refunded tombstone on an active Annual row after a newer subscription.updated', async ({
    assert,
  }) => {
    const { user } = await signInTestUser(baseOrigin, 'annual-updated-before-refund@example.com')
    const seeded = await grantProAnnual(user)
    seeded.providerSubscriptionId = 'sub_newer_update'
    seeded.lastWebhookEventAt = DateTime.utc(2026, 12, 12, 12, 5, 0)
    await seeded.save()

    const paidAt = DateTime.utc(2026, 12, 12, 12, 0, 0)
    const refundedAt = DateTime.utc(2026, 12, 12, 12, 2, 0)

    const refundedBody = JSON.stringify({
      type: 'order.refunded',
      timestamp: refundedAt.toISO(),
      data: {
        id: 'ord_refund_older_than_sub',
        status: 'refunded',
        customer_id: 'cst_older_than_sub',
        product_id: billingConfig.products.once,
        customer: { id: 'cst_older_than_sub', external_id: String(user.id) },
      },
    })

    const refundedRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(refundedBody, { webhookId: 'msg_older_refund_on_annual_1' }),
      body: refundedBody,
    })
    assert.equal(refundedRes.status, 202)
    assert.deepEqual(await refundedRes.json(), { received: true, applied: true })

    const paidBody = JSON.stringify({
      type: 'order.paid',
      timestamp: paidAt.toISO(),
      data: {
        id: 'ord_refund_older_than_sub',
        status: 'paid',
        customer_id: 'cst_older_than_sub',
        product_id: billingConfig.products.once,
        customer: { id: 'cst_older_than_sub', external_id: String(user.id) },
      },
    })

    const paidRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(paidBody, { webhookId: 'msg_older_paid_on_annual_1' }),
      body: paidBody,
    })
    assert.equal(paidRes.status, 202)
    assert.deepEqual(await paidRes.json(), { received: true, applied: false })

    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.billingKind, BillingKind.ANNUAL)
    assert.equal(entitlement?.status, EntitlementStatus.ACTIVE)
    assert.equal(entitlement?.providerOrderId, 'ord_refund_older_than_sub')
    assert.isTrue(entitlement?.hasActivePro())
  })

  test('ignores delayed order.paid for an older order after a newer Lifetime order replaced providerOrderId', async ({
    assert,
  }) => {
    const { user } = await signInTestUser(baseOrigin, 'multi-order-stale-paid@example.com')
    const olderPaidAt = DateTime.utc(2026, 12, 12, 12, 0, 0)
    const newerPaidAt = DateTime.utc(2026, 12, 12, 12, 10, 0)

    const newerPaidBody = JSON.stringify({
      type: 'order.paid',
      timestamp: newerPaidAt.toISO(),
      data: {
        id: 'ord_newer_active',
        status: 'paid',
        customer_id: 'cst_multi_order',
        product_id: billingConfig.products.once,
        customer: { id: 'cst_multi_order', external_id: String(user.id) },
      },
    })

    const newerRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(newerPaidBody, { webhookId: 'msg_newer_paid_1' }),
      body: newerPaidBody,
    })
    assert.equal(newerRes.status, 202)
    assert.deepEqual(await newerRes.json(), { received: true, applied: true })

    const olderPaidBody = JSON.stringify({
      type: 'order.paid',
      timestamp: olderPaidAt.toISO(),
      data: {
        id: 'ord_older_replaced',
        status: 'paid',
        customer_id: 'cst_multi_order',
        product_id: billingConfig.products.once,
        customer: { id: 'cst_multi_order', external_id: String(user.id) },
      },
    })

    const olderRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(olderPaidBody, { webhookId: 'msg_older_paid_1' }),
      body: olderPaidBody,
    })

    assert.equal(olderRes.status, 202)
    assert.deepEqual(await olderRes.json(), { received: true, applied: false })

    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.providerOrderId, 'ord_newer_active')
    assert.equal(entitlement?.lastWebhookEventAt?.toSeconds(), newerPaidAt.toSeconds())
    assert.isTrue(entitlement?.hasActivePro())
  })

  test('ignores stale order.refunded for an older order after a newer refunded Lifetime order', async ({
    assert,
  }) => {
    const { user } = await signInTestUser(baseOrigin, 'multi-order-stale-refund@example.com')
    const olderRefundAt = DateTime.utc(2026, 12, 12, 12, 5, 0)
    const newerRefundAt = DateTime.utc(2026, 12, 12, 12, 10, 0)

    const newerRefundBody = JSON.stringify({
      type: 'order.refunded',
      timestamp: newerRefundAt.toISO(),
      data: {
        id: 'ord_newer_refunded',
        status: 'refunded',
        customer_id: 'cst_multi_refund',
        product_id: billingConfig.products.once,
        customer: { id: 'cst_multi_refund', external_id: String(user.id) },
      },
    })

    const newerRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(newerRefundBody, { webhookId: 'msg_newer_refund_1' }),
      body: newerRefundBody,
    })
    assert.equal(newerRes.status, 202)
    assert.deepEqual(await newerRes.json(), { received: true, applied: true })

    const olderRefundBody = JSON.stringify({
      type: 'order.refunded',
      timestamp: olderRefundAt.toISO(),
      data: {
        id: 'ord_older_refunded',
        status: 'refunded',
        customer_id: 'cst_multi_refund',
        product_id: billingConfig.products.once,
        customer: { id: 'cst_multi_refund', external_id: String(user.id) },
      },
    })

    const olderRes = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(olderRefundBody, { webhookId: 'msg_older_refund_1' }),
      body: olderRefundBody,
    })

    assert.equal(olderRes.status, 202)
    assert.deepEqual(await olderRes.json(), { received: true, applied: false })

    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.providerOrderId, 'ord_newer_refunded')
    assert.equal(entitlement?.status, EntitlementStatus.EXPIRED)
    assert.equal(entitlement?.lastWebhookEventAt?.toSeconds(), newerRefundAt.toSeconds())
  })

  test('protects active Lifetime Pro when order.refunded arrives for a different Lifetime order', async ({
    assert,
  }) => {
    const { user } = await signInTestUser(baseOrigin, 'protect-active-lifetime-order@example.com')
    const seeded = await grantProLifetime(user)
    seeded.providerOrderId = 'ord_active_lifetime'
    await seeded.save()

    const otherRefundBody = JSON.stringify({
      type: 'order.refunded',
      timestamp: DateTime.utc(2026, 12, 12, 12, 10, 0).toISO(),
      data: {
        id: 'ord_unrelated_lifetime',
        status: 'refunded',
        customer_id: 'cst_active_lifetime',
        product_id: billingConfig.products.once,
        customer: { id: 'cst_active_lifetime', external_id: String(user.id) },
      },
    })

    const res = await fetch(`${baseOrigin}${urlFor.post('receive_polar_webhook').url}`, {
      method: 'POST',
      headers: signPolarWebhookRequest(otherRefundBody, { webhookId: 'msg_other_order_refund_1' }),
      body: otherRefundBody,
    })

    assert.equal(res.status, 202)
    assert.deepEqual(await res.json(), { received: true, applied: false })

    const entitlement = await UserEntitlement.forUser(user.id)
    assert.equal(entitlement?.billingKind, BillingKind.LIFETIME)
    assert.equal(entitlement?.status, EntitlementStatus.ACTIVE)
    assert.equal(entitlement?.providerOrderId, 'ord_active_lifetime')
    assert.isTrue(entitlement?.hasActivePro())
  })
})
