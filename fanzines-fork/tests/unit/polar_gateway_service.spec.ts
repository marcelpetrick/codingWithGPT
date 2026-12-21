import { test } from '@japa/runner'
import billingConfig from '#config/billing'
import BillingUnavailableException from '#exceptions/billing_unavailable_exception'
import PolarGatewayService from '#services/polar_gateway_service'

test.group('PolarGatewayService', (group) => {
  group.each.setup(() => {
    const originalFetch = globalThis.fetch
    const originalToken = billingConfig.accessToken
    return () => {
      globalThis.fetch = originalFetch
      billingConfig.accessToken = originalToken
    }
  })

  test('posts expected checkout payload and returns id and url', async ({ assert }) => {
    const calls: Array<{ url: string; init?: RequestInit }> = []
    billingConfig.accessToken = 'polar_oat_unit_test'
    globalThis.fetch = (async (input, init) => {
      calls.push({ url: String(input), init })
      return new Response(
        JSON.stringify({ id: 'chk_123', url: 'https://sandbox.polar.sh/checkout/chk_123' }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      )
    }) as typeof fetch

    const gateway = new PolarGatewayService()
    const result = await gateway.createCheckout({
      userId: 42,
      email: 'maker@example.com',
      name: 'Ada Zine',
      productId: 'prod_annual_1',
      prices: [
        { currency: 'COP', amount: 1990000 },
        { currency: 'USD', amount: 999 },
      ],
      customerIpAddress: '203.0.113.7',
      successUrl: 'https://fanzines.app/en/zines?checkout=success',
      locale: 'en',
    })

    assert.deepEqual(result, {
      id: 'chk_123',
      url: 'https://sandbox.polar.sh/checkout/chk_123',
    })
    assert.lengthOf(calls, 1)
    assert.equal(calls[0].url, `${billingConfig.apiBaseUrl}/v1/checkouts/`)
    assert.equal(calls[0].init?.method, 'POST')
    assert.deepEqual(calls[0].init?.headers, {
      'Authorization': 'Bearer polar_oat_unit_test',
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    })
    assert.deepEqual(JSON.parse(String(calls[0].init?.body)), {
      products: ['prod_annual_1'],
      currency: 'cop',
      prices: {
        prod_annual_1: [
          { amount_type: 'fixed', price_currency: 'cop', price_amount: 1990000 },
          { amount_type: 'fixed', price_currency: 'usd', price_amount: 999 },
        ],
      },
      customer_ip_address: '203.0.113.7',
      external_customer_id: '42',
      customer_email: 'maker@example.com',
      customer_name: 'Ada Zine',
      success_url: 'https://fanzines.app/en/zines?checkout=success',
      locale: 'en',
      metadata: { user_id: '42' },
    })
  })

  test('omits customer_name when user name is null', async ({ assert }) => {
    const bodies: Array<Record<string, unknown>> = []
    billingConfig.accessToken = 'polar_oat_unit_test'
    globalThis.fetch = (async (_input, init) => {
      bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>)
      return new Response(
        JSON.stringify({ id: 'chk_noname', url: 'https://sandbox.polar.sh/checkout/chk_noname' }),
        { status: 201 }
      )
    }) as typeof fetch

    const gateway = new PolarGatewayService()
    await gateway.createCheckout({
      userId: 7,
      email: 'noname@example.com',
      name: null,
      productId: 'prod_once_1',
      prices: [{ currency: 'USD', amount: 2999 }],
      successUrl: 'https://fanzines.app/zines?checkout=success',
      locale: 'es',
    })

    assert.notProperty(bodies[0], 'customer_name')
    assert.equal(bodies[0].locale, 'es')
  })

  test('posts expected customer portal payload and appends locale to portal url', async ({
    assert,
  }) => {
    const calls: Array<{ url: string; init?: RequestInit }> = []
    billingConfig.accessToken = 'polar_oat_portal_test'
    globalThis.fetch = (async (input, init) => {
      calls.push({ url: String(input), init })
      return new Response(
        JSON.stringify({
          customer_portal_url:
            'https://sandbox.polar.sh/fanzines/portal?customer_session_token=polar_cst_1',
        }),
        { status: 201 }
      )
    }) as typeof fetch

    const gateway = new PolarGatewayService()
    const result = await gateway.createCustomerPortalSession({
      externalCustomerId: '42',
      returnUrl: 'https://fanzines.app/pt-br/zines',
      locale: 'pt-BR',
    })

    assert.deepEqual(result, {
      customerPortalUrl:
        'https://sandbox.polar.sh/fanzines/portal?customer_session_token=polar_cst_1&locale=pt-BR',
    })
    assert.lengthOf(calls, 1)
    assert.equal(calls[0].url, `${billingConfig.apiBaseUrl}/v1/customer-sessions/`)
    assert.deepEqual(JSON.parse(String(calls[0].init?.body)), {
      external_customer_id: '42',
      return_url: 'https://fanzines.app/pt-br/zines',
    })
  })

  test('throws BillingUnavailableException without calling fetch when access token is missing', async ({
    assert,
  }) => {
    const calls: string[] = []
    billingConfig.accessToken = undefined
    globalThis.fetch = (async (input) => {
      calls.push(String(input))
      return new Response('{}', { status: 200 })
    }) as typeof fetch

    const gateway = new PolarGatewayService()
    await assert.rejects(
      () =>
        gateway.createCheckout({
          userId: 1,
          email: 'a@example.com',
          name: null,
          productId: 'prod_once_1',
          prices: [{ currency: 'USD', amount: 2999 }],
          successUrl: 'https://fanzines.app/zines',
          locale: 'es',
        }),
      BillingUnavailableException
    )
    assert.lengthOf(calls, 0)
  })

  test('throws BillingUnavailableException when Polar returns a non-2xx response', async ({
    assert,
  }) => {
    billingConfig.accessToken = 'polar_oat_unit_test'
    globalThis.fetch = (async () => new Response('upstream error', { status: 502 })) as typeof fetch

    const gateway = new PolarGatewayService()
    await assert.rejects(
      () =>
        gateway.createCustomerPortalSession({
          externalCustomerId: '1',
          returnUrl: 'https://fanzines.app/zines',
          locale: 'es',
        }),
      BillingUnavailableException
    )
  })

  test('throws BillingUnavailableException when fetch rejects with a network error', async ({
    assert,
  }) => {
    billingConfig.accessToken = 'polar_oat_unit_test'
    globalThis.fetch = (async () => {
      throw new Error('network down')
    }) as typeof fetch

    const gateway = new PolarGatewayService()
    await assert.rejects(
      () =>
        gateway.createCheckout({
          userId: 1,
          email: 'a@example.com',
          name: null,
          productId: 'prod_once_1',
          prices: [{ currency: 'USD', amount: 2999 }],
          successUrl: 'https://fanzines.app/zines',
          locale: 'es',
        }),
      BillingUnavailableException
    )
  })

  test('throws BillingUnavailableException when checkout response is {label}')
    .with([
      { label: 'not valid JSON', body: 'not-json' },
      { label: 'missing url', body: JSON.stringify({ id: 'chk_missing_url' }) },
    ])
    .run(async ({ assert }, row) => {
      billingConfig.accessToken = 'polar_oat_unit_test'
      globalThis.fetch = (async () => new Response(row.body, { status: 200 })) as typeof fetch

      const gateway = new PolarGatewayService()
      await assert.rejects(
        () =>
          gateway.createCheckout({
            userId: 1,
            email: 'a@example.com',
            name: null,
            productId: 'prod_once_1',
            prices: [{ currency: 'USD', amount: 2999 }],
            successUrl: 'https://fanzines.app/zines',
            locale: 'es',
          }),
        BillingUnavailableException
      )
    })

  test('throws BillingUnavailableException when portal response {label}')
    .with([
      {
        label: 'omits customer_portal_url',
        body: JSON.stringify({ token: 'polar_mst_only' }),
      },
      {
        label: 'returns an invalid customer_portal_url',
        body: JSON.stringify({ customer_portal_url: 'not a valid url' }),
      },
    ])
    .run(async ({ assert }, row) => {
      billingConfig.accessToken = 'polar_oat_unit_test'
      globalThis.fetch = (async () => new Response(row.body, { status: 200 })) as typeof fetch

      const gateway = new PolarGatewayService()
      await assert.rejects(
        () =>
          gateway.createCustomerPortalSession({
            externalCustomerId: '1',
            returnUrl: 'https://fanzines.app/zines',
            locale: 'es',
          }),
        BillingUnavailableException
      )
    })
})
