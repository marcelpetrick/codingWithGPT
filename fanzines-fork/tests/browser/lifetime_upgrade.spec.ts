import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { urlFor } from '@adonisjs/core/services/url_builder'
import limiter from '@adonisjs/limiter/services/main'
import billingConfig from '#config/billing'
import { UserFactory } from '#database/factories/user_factory'
import PolarGatewayService from '#services/polar_gateway_service'
import {
  grantCanceledAnnualInGracePeriod,
  grantProAnnual,
  grantProLifetime,
  useTestProPricing,
} from '#tests/helpers/entitlement_fixtures'
import { FakePolarGatewayService, signPolarWebhookRequest } from '#tests/helpers/fake_polar_gateway'

test.group('Annual to lifetime upgrade', (group) => {
  group.setup(useTestProPricing)
  group.each.setup(() => testUtils.db().truncate())
  // WebKit rejects the default test cookie domain when it includes the HTTP port.
  group.each.setup(({ context }) =>
    context.browserContext.initiateSession({ domain: process.env.HOST })
  )
  group.each.setup(() => () => limiter.clear(['memory']))

  test('discloses annual terms through {timing} lifetime confirmation in {locale}')
    .with([
      {
        locale: 'en',
        timing: 'delayed',
        ending: false,
        width: 390,
        upgrade: 'Upgrade to Lifetime ($29.99 once)',
        billing: 'Manage billing',
        status: 'Renews on Jan 15, 2099',
        terms:
          'Pro Annual renews separately on Jan 15, 2099, even with Lifetime. Cancel renewal in Polar to avoid another charge.',
        confirmed: 'Pro Lifetime is active ($29.99 once)',
        historical: 'At checkout, Pro Annual was set to renew on Jan 15, 2099.',
      },
      {
        locale: 'fr',
        timing: 'immediate',
        ending: true,
        width: 1280,
        upgrade: 'Passer à Pro à vie (paiement unique de 29,99 $US)',
        billing: 'Gérer la facturation',
        status: 'Se termine le 15 janv. 2099',
        terms:
          'Le renouvellement est désactivé. Pro Annuel prend fin le 15 janv. 2099. Aucune démarche nécessaire.',
        confirmed: 'Pro à vie est actif (paiement unique de 29,99 $US)',
        historical:
          'Au début du paiement, le renouvellement était désactivé et Pro Annuel devait prendre fin le 15 janv. 2099.',
      },
    ] as const)
    .run(async ({ visit, route, browserContext, swap }, row) => {
      const user = await UserFactory.create()
      const currentPeriodEnd = DateTime.fromISO('2099-01-15T12:00:00Z')
      const grant = row.ending ? grantCanceledAnnualInGracePeriod : grantProAnnual
      await grant(user, { currentPeriodEnd })
      await browserContext.loginAs(user)
      // Stub Polar checkout with a link back to the URL supplied by the app.
      const polar = new FakePolarGatewayService()
      swap(PolarGatewayService, polar)
      const page = await visit(route('localized.pro_pages.show', { locale: row.locale }))
      await page.setViewportSize({ width: row.width, height: 844 })
      const origin = new URL(page.url()).origin
      await page.route('https://sandbox.polar.sh/checkout/**', async (intercepted) => {
        const url = new URL(polar.checkouts[0].request.successUrl)
        await intercepted.fulfill({
          contentType: 'text/html',
          body: `<a href="${origin}${url.pathname}${url.search}">Return to Fanzines</a>`,
        })
      })

      const banner = page.getByTestId('pro-status-banner')
      const card = page.getByTestId('plan-card-once')
      const billing = page.getByRole('button', { name: row.billing, exact: true })
      const upgrade = page.getByRole('button', { name: row.upgrade, exact: true })
      await page.assertVisible(banner.getByText(row.status, { exact: true }))
      await page.assertElementsCount(billing, 1)
      await page.assertVisible(banner.getByRole('button', { name: row.billing, exact: true }))
      await page.assertElementsCount(upgrade, 1)
      await page.assertElementsCount(page.getByText(row.terms, { exact: true }), 1)
      await page.assertVisible(card.getByText(row.terms, { exact: true }))
      await card
        .getByRole('button', { name: row.upgrade, description: row.terms, exact: true })
        .click()
      const returnLink = page.getByRole('link', { name: 'Return to Fanzines', exact: true })
      await returnLink.waitFor()

      const returned = page.getByTestId('checkout-return-banner')
      const body = JSON.stringify({
        type: 'order.paid',
        data: {
          id: 'ord_upgrade',
          product_id: billingConfig.products.once,
          customer: { external_id: String(user.id) },
        },
      })
      const confirmPayment = () =>
        browserContext.request.post(urlFor.post('receive_polar_webhook').url, {
          headers: signPolarWebhookRequest(body),
          data: body,
        })

      if (row.timing === 'immediate') await confirmPayment()
      await browserContext.setExtraHTTPHeaders({})
      await returnLink.click()
      await page.waitForURL(
        (url) =>
          url.pathname === route('localized.zines.index', { locale: row.locale }) && !url.search
      )
      if (row.timing === 'delayed') {
        await page.assertTextContains(
          returned,
          'Awaiting confirmation of Pro Lifetime ($29.99 once)'
        )
        await page.assertTextContains(returned, row.terms)
        await page.assertElementsCount(billing, 1)
        await page.assertVisible(
          returned.getByRole('button', { name: 'Refresh status', exact: true })
        )
        await page.assertNotExists(page.getByTestId('zines-lifetime-link'))
        await confirmPayment()
      }

      await returned.getByText(row.confirmed, { exact: true }).waitFor({ timeout: 10_000 })
      await page.assertTextContains(returned, row.historical)
      await page.assertElementsCount(billing, 1)
      await page.assertVisible(returned.getByRole('button', { name: row.billing, exact: true }))
    })

  test('shows the annual end date when only {signal} indicates cancellation')
    .with([
      { signal: 'cancelAtPeriodEnd', grant: grantProAnnual, cancelAtPeriodEnd: true },
      {
        signal: 'canceled status',
        grant: grantCanceledAnnualInGracePeriod,
        cancelAtPeriodEnd: false,
      },
    ])
    .run(async ({ browserContext, visit, route }, { grant, cancelAtPeriodEnd }) => {
      const user = await UserFactory.create()
      const annual = await grant(user, {
        currentPeriodEnd: DateTime.fromISO('2099-01-15T12:00:00Z'),
      })
      annual.cancelAtPeriodEnd = cancelAtPeriodEnd
      await annual.save()
      await browserContext.loginAs(user)
      const page = await visit(route('localized.pro_pages.show', { locale: 'en' }))
      await page.assertVisible(
        page.getByTestId('pro-status-banner').getByText('Cancels on Jan 15, 2099', { exact: true })
      )
      await page.assertTextContains(
        page.getByTestId('plan-card-once'),
        'Annual renewal is off. Pro Annual ends on Jan 15, 2099. No action needed.'
      )
    })

  test('manual refresh confirms lifetime after automatic retries have finished', async ({
    visit,
    route,
    browserContext,
  }) => {
    const user = await UserFactory.create()
    await grantCanceledAnnualInGracePeriod(user, {
      currentPeriodEnd: DateTime.fromISO('2099-01-15T12:00:00Z'),
    })
    await browserContext.loginAs(user)
    await browserContext.clock.install()
    const firstRefresh = browserContext.waitForEvent(
      'response',
      (response) => response.request().headers()['x-inertia-partial-data'] === 'plan'
    )
    const page = await visit(
      `${route('localized.zines.index', { locale: 'en' })}?checkout=lifetime-upgrade`
    )
    const banner = page.getByTestId('checkout-return-banner')
    await page.assertTextContains(banner, 'Annual renewal is off. Pro Annual ends on Jan 15, 2099.')

    await page.assertVisible(
      banner.getByText('Awaiting confirmation of Pro Lifetime', { exact: true })
    )

    // Advance the browser clock past the remaining retries, then wait for the last plan response.
    await firstRefresh
    await banner
      .getByRole('button', { name: 'Refresh status', exact: true, disabled: false })
      .waitFor()
    const refreshed = page.waitForResponse(
      (response) => response.request().headers()['x-inertia-partial-data'] === 'plan'
    )
    await page.clock.fastForward(7000)
    await refreshed

    const body = JSON.stringify({
      type: 'order.paid',
      data: {
        id: 'ord_manual',
        product_id: billingConfig.products.once,
        customer: { external_id: String(user.id) },
      },
    })
    await browserContext.request.post(urlFor.post('receive_polar_webhook').url, {
      headers: signPolarWebhookRequest(body),
      data: body,
    })
    const refresh = banner.getByRole('button', { name: 'Refresh status', exact: true })
    await refresh.click()
    await page.assertVisible(banner.getByText('Pro Lifetime is active', { exact: true }))
    await page.assertNotExists(refresh)
  })

  test('keeps billing available after dismissing a confirmed Lifetime notice and opens the Polar portal', async ({
    visit,
    route,
    browserContext,
    swap,
  }) => {
    const user = await UserFactory.create()
    await grantProLifetime(user)
    await browserContext.loginAs(user)
    swap(PolarGatewayService, new FakePolarGatewayService())
    const page = await visit(
      `${route('localized.zines.index', { locale: 'en' })}?checkout=lifetime-upgrade`
    )
    await page.route('https://sandbox.polar.sh/portal/**', (intercepted) =>
      intercepted.fulfill({ status: 200, body: 'Polar portal' })
    )
    const banner = page.getByTestId('checkout-return-banner')
    const account = page.getByRole('complementary', { name: 'Plan and billing', exact: true })
    const billing = { name: 'Manage billing', exact: true }
    await page.assertVisible(banner.getByRole('button', billing))
    await page.assertNotExists(account.getByRole('button', billing))
    await banner.getByRole('button', { name: 'Close', exact: true }).click()
    await page.assertNotExists(banner)
    const accountBilling = account.getByRole('button', billing)
    await page.assertVisible(accountBilling)
    await accountBilling.click()
    await page.waitForURL('https://sandbox.polar.sh/portal/**')
  })
})
