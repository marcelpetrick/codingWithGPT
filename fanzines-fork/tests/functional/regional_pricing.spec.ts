import { mkdtempDisposable, stat, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { urlFor } from '@adonisjs/core/services/url_builder'
import limiter from '@adonisjs/limiter/services/main'
import { cloudflareConfig } from '#config/app'
import billingConfig from '#config/billing'
import PolarGatewayService from '#services/polar_gateway_service'
import { extractInertiaPageFromHtml, useTestProPricing } from '#tests/helpers/entitlement_fixtures'
import { FakePolarGatewayService } from '#tests/helpers/fake_polar_gateway'
import { signInTestUser } from '#tests/helpers/zine_fixtures'
import type { ProPrice } from '../../types/billing.js'

const baseOrigin = `http://${process.env.HOST ?? '127.0.0.1'}:${process.env.PORT}`

test.group('Regional Pro prices', (group) => {
  group.setup(useTestProPricing)
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => () => limiter.clear(['memory']))
  group.each.setup(() => {
    const { pricingFile } = billingConfig
    const originalTrust = cloudflareConfig.trustHeaders
    return () => {
      billingConfig.pricingFile = pricingFile
      cloudflareConfig.trustHeaders = originalTrust
    }
  })

  test('shows {currency} for {country} with trusted headers set to {trust}')
    .with([
      {
        country: 'CO',
        trust: true,
        currency: 'COP',
        free: 'COP 0',
        annual: 'COP 19,900',
        once: 'COP 59,900',
      },
      { country: 'JP', trust: true, currency: 'JPY', free: '¥0', annual: '¥1,100', once: '¥3,300' },
      { country: 'ES', trust: true, currency: 'EUR', free: '€0', annual: '€9.99', once: '€29.99' },
      {
        country: 'CO,BR',
        trust: true,
        currency: 'USD',
        free: '$0',
        annual: '$9.99',
        once: '$29.99',
      },
      { country: 'CO', trust: false, currency: 'USD', free: '$0', annual: '$9.99', once: '$29.99' },
    ])
    .run(async ({ assert }, row) => {
      cloudflareConfig.trustHeaders = row.trust
      const proUrl = baseOrigin + urlFor('localized.pro_pages.show', { locale: 'en' })
      const response = await fetch(proUrl, { headers: { 'CF-IPCountry': row.country } })
      assert.equal(response.status, 200)
      assert.include(response.headers.get('cache-control') ?? '', 'no-store')
      const { props } = extractInertiaPageFromHtml<{
        prices: { free: string } & Record<'annual' | 'once', { raw: ProPrice; formatted: string }>
      }>(await response.text())
      assert.equal(props.prices.free.replaceAll('\u00a0', ' '), row.free)
      for (const plan of ['annual', 'once'] as const) {
        assert.equal(props.prices[plan].raw.currency, row.currency)
        assert.equal(props.prices[plan].formatted.replaceAll('\u00a0', ' '), row[plan])
      }
    })

  test('ignores client price and country fields for {plan} with trust set to {trust}')
    .with([
      { plan: 'annual', trust: true, currency: 'COP', amount: 1990000 },
      { plan: 'once', trust: false, currency: 'USD', amount: 2999 },
    ])
    .run(async ({ assert, swap }, row) => {
      cloudflareConfig.trustHeaders = row.trust
      const polar = new FakePolarGatewayService()
      // Replace the external Polar checkout API.
      swap(PolarGatewayService, polar)
      const { headers } = await signInTestUser(baseOrigin, 'regional@example.com')
      const response = await fetch(baseOrigin + urlFor.post('billing_checkouts.store').url, {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
          'X-Inertia': 'true',
          'CF-IPCountry': 'CO',
          'CF-Connecting-IP': row.trust ? '203.0.113.7' : 'unknown',
        },
        body: JSON.stringify({
          plan: row.plan,
          expectedPrice: { currency: row.currency, amount: row.amount },
          country: 'IN',
          currency: 'INR',
          amount: 1,
          headers: { 'cf-ipcountry': 'IN' },
        }),
        redirect: 'manual',
      })
      assert.equal(response.status, 409)
      const checkout = polar.checkouts[0].request
      const expected = [{ currency: row.currency, amount: row.amount }]
      if (row.trust) expected.push({ currency: 'USD', amount: row.plan === 'annual' ? 999 : 2999 })
      assert.deepEqual(checkout.prices, expected)
      assert.equal(checkout.customerIpAddress, row.trust ? '203.0.113.7' : undefined)
    })

  test('returns an older client without a quote to its localized Pro page', async ({
    assert,
    swap,
  }) => {
    // Replace the external Polar checkout API.
    swap(PolarGatewayService, new FakePolarGatewayService())
    const { headers } = await signInTestUser(baseOrigin, 'old-client@example.com')
    const checkout = urlFor.post('localized.billing_checkouts.store', { locale: 'fr' })
    const response = await fetch(baseOrigin + checkout.url, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json', 'X-Inertia': 'true' },
      body: JSON.stringify({ plan: 'annual' }),
      redirect: 'manual',
    })
    assert.equal(response.status, 302)
    assert.equal(
      response.headers.get('location'),
      urlFor('localized.pro_pages.show', { locale: 'fr' })
    )
  })

  test('blocks {label} on the Pro page and at checkout until the catalog is repaired')
    .with([
      { label: 'malformed JSON', contents: '{' },
      {
        label: 'a fractional price',
        contents: JSON.stringify({
          default: { currency: 'USD', annual: 999.5, once: 2999 },
          markets: [],
        }),
      },
      {
        label: 'a non-ISO country',
        contents: JSON.stringify({
          default: { currency: 'USD', annual: 999, once: 2999 },
          markets: [{ countries: ['UK'], currency: 'GBP', annual: 899, once: 2499 }],
        }),
      },
      {
        label: 'overlapping markets',
        contents: JSON.stringify({
          default: { currency: 'USD', annual: 999, once: 2999 },
          markets: [
            { countries: ['GB'], currency: 'GBP', annual: 899, once: 2499 },
            { countries: ['IE', 'GB'], currency: 'EUR', annual: 999, once: 2999 },
          ],
        }),
      },
    ])
    .run(async ({ assert, swap }, row) => {
      // flow-allow testing.md: a disposable directory isolates runtime edits without changing the shipped catalog
      await using directory = await mkdtempDisposable(join(tmpdir(), 'pro-pricing-'))
      billingConfig.pricingFile = pathToFileURL(join(directory.path, 'pro.json'))
      await writeFile(billingConfig.pricingFile, row.contents)
      const polar = new FakePolarGatewayService()
      // Replace the external Polar checkout API.
      swap(PolarGatewayService, polar)
      const { headers } = await signInTestUser(baseOrigin, 'repair@example.com')
      const visitor = { ...headers, 'CF-IPCountry': 'GB', 'Content-Type': 'application/json' }
      const proUrl = baseOrigin + urlFor('pro_pages.show')
      const checkoutUrl = baseOrigin + urlFor.post('billing_checkouts.store').url
      const request = {
        method: 'POST',
        headers: { ...visitor, 'X-Inertia': 'true' },
        redirect: 'manual',
        body: JSON.stringify({ plan: 'annual', expectedPrice: { currency: 'USD', amount: 700 } }),
      } as const
      const blockedPage = await fetch(proUrl, { headers: visitor })
      const blockedCheckout = await fetch(checkoutUrl, request)
      assert.equal(blockedPage.status, 500)
      assert.equal(blockedCheckout.status, 500)
      assert.isEmpty(polar.checkouts)

      await writeFile(
        billingConfig.pricingFile,
        JSON.stringify({
          default: { currency: 'USD', annual: 999, once: 2999 },
          markets: [{ countries: ['GB'], currency: 'USD', annual: 700, once: 2100 }],
        })
      )
      const recoveredPage = await fetch(proUrl, { headers: visitor })
      assert.equal(recoveredPage.status, 200)
      const resumed = await fetch(checkoutUrl, request)
      assert.equal(resumed.status, 409)
      assert.equal(resumed.headers.get('x-inertia-location'), polar.checkouts[0].response.url)
      assert.deepEqual(polar.checkouts[0].request.prices, [{ currency: 'USD', amount: 700 }])
    })

  test('removing a market invalidates an open quote and shows the default on refresh', async ({
    assert,
    swap,
  }) => {
    // flow-allow testing.md: use a disposable directory for live edits without changing the app catalog or installing a filesystem plugin
    await using directory = await mkdtempDisposable(join(tmpdir(), 'pro-pricing-'))
    billingConfig.pricingFile = pathToFileURL(join(directory.path, 'pro.json'))
    const fallback = { currency: 'USD', annual: 925, once: 2900 }
    const market = { countries: ['CA'], currency: 'USD', annual: 700, once: 2100 }
    await writeFile(
      billingConfig.pricingFile,
      JSON.stringify({ default: fallback, markets: [market] })
    )
    // Replace the external Polar checkout API.
    swap(PolarGatewayService, new FakePolarGatewayService())
    const { headers } = await signInTestUser(baseOrigin, 'catalog@example.com')
    const visitor = { 'Cookie': headers.Cookie, 'CF-IPCountry': 'CA' }
    const proUrl = baseOrigin + urlFor('localized.pro_pages.show', { locale: 'en' })
    const initial = await fetch(proUrl, { headers: visitor })
    const { props } = extractInertiaPageFromHtml<{ prices: { annual: { raw: ProPrice } } }>(
      await initial.text()
    )
    assert.deepEqual(props.prices.annual.raw, { currency: 'USD', amount: 700 })

    await writeFile(billingConfig.pricingFile, JSON.stringify({ default: fallback, markets: [] }))
    const checkout = urlFor.post('localized.billing_checkouts.store', { locale: 'en' })
    const response = await fetch(baseOrigin + checkout.url, {
      method: 'POST',
      headers: { ...headers, ...visitor, 'Content-Type': 'application/json', 'Referer': proUrl },
      body: JSON.stringify({ plan: 'annual', expectedPrice: props.prices.annual.raw }),
      redirect: 'manual',
    })
    assert.equal(response.status, 302)
    assert.equal(new URL(response.headers.get('location')!, baseOrigin).href, proUrl)
    const refreshed = await fetch(proUrl, { headers: visitor })
    const updated = extractInertiaPageFromHtml<{ prices: { annual: { formatted: string } } }>(
      await refreshed.text()
    )
    assert.equal(updated.props.prices.annual.formatted, '$9.25')
  })

  test('re-reads a live catalog edit even when file size and mtime stay identical', async ({
    assert,
    swap,
  }) => {
    // flow-allow testing.md: use a disposable directory for live edits without changing the app catalog or installing a filesystem plugin
    await using directory = await mkdtempDisposable(join(tmpdir(), 'pro-pricing-'))
    billingConfig.pricingFile = pathToFileURL(join(directory.path, 'pro.json'))
    const fallback = { currency: 'USD', annual: 925, once: 2900 }
    const initialCatalog = JSON.stringify({
      default: fallback,
      markets: [{ countries: ['CA'], currency: 'USD', annual: 700, once: 2100 }],
    })
    const updatedCatalog = JSON.stringify({
      default: fallback,
      markets: [{ countries: ['CA'], currency: 'USD', annual: 800, once: 2100 }],
    })
    assert.equal(initialCatalog.length, updatedCatalog.length)

    await writeFile(billingConfig.pricingFile, initialCatalog)
    const initialStat = await stat(billingConfig.pricingFile)

    // Replace the external Polar checkout API.
    swap(PolarGatewayService, new FakePolarGatewayService())
    const { headers } = await signInTestUser(baseOrigin, 'same-mtime@example.com')
    const visitor = { 'Cookie': headers.Cookie, 'CF-IPCountry': 'CA' }
    const proUrl = baseOrigin + urlFor('localized.pro_pages.show', { locale: 'en' })
    const initial = await fetch(proUrl, { headers: visitor })
    const { props } = extractInertiaPageFromHtml<{ prices: { annual: { raw: ProPrice } } }>(
      await initial.text()
    )
    assert.deepEqual(props.prices.annual.raw, { currency: 'USD', amount: 700 })

    await writeFile(billingConfig.pricingFile, updatedCatalog)
    await utimes(billingConfig.pricingFile, initialStat.atime, initialStat.mtime)

    const checkout = urlFor.post('localized.billing_checkouts.store', { locale: 'en' })
    const response = await fetch(baseOrigin + checkout.url, {
      method: 'POST',
      headers: { ...headers, ...visitor, 'Content-Type': 'application/json', 'Referer': proUrl },
      body: JSON.stringify({ plan: 'annual', expectedPrice: props.prices.annual.raw }),
      redirect: 'manual',
    })
    assert.equal(response.status, 302)
    assert.equal(new URL(response.headers.get('location')!, baseOrigin).href, proUrl)

    const refreshed = await fetch(proUrl, { headers: visitor })
    const updated = extractInertiaPageFromHtml<{ prices: { annual: { formatted: string } } }>(
      await refreshed.text()
    )
    assert.equal(updated.props.prices.annual.formatted, '$8')
  })
})
