import { saveToCloud } from '#tests/helpers/save_menu'
import { openPhotoAtCapacity } from '#tests/helpers/cloud_editor'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { useFakeDisk } from '#tests/helpers/drive'
import limiter from '@adonisjs/limiter/services/main'
import PolarGatewayService from '#services/polar_gateway_service'
import { FakePolarGatewayService } from '#tests/helpers/fake_polar_gateway'
import { UserFactory } from '#database/factories/user_factory'
import {
  grantLapsedProAnnual,
  grantProAnnual,
  useTestProPricing,
} from '#tests/helpers/entitlement_fixtures'
import { setupPublishedZine } from '#tests/helpers/zine_fixtures'

test.group('Pro page, checkout return, and unbranded reader UI', (group) => {
  group.setup(useTestProPricing)
  group.each.setup(() => testUtils.db().truncate())
  // WebKit rejects the default test cookie domain when it includes the HTTP port.
  group.each.setup(({ context }) =>
    context.browserContext.initiateSession({ domain: process.env.HOST })
  )
  group.each.setup(() => () => limiter.clear(['memory']))

  test('asks the buyer to review the new price when the country changes before checkout', async ({
    visit,
    route,
    browserContext,
    swap,
  }) => {
    // Replace the external Polar checkout API.
    swap(PolarGatewayService, new FakePolarGatewayService())
    await browserContext.loginAs(await UserFactory.create())
    await browserContext.setExtraHTTPHeaders({ 'CF-IPCountry': 'ES' })
    const page = await visit(route('localized.pro_pages.show', { locale: 'en' }))
    const annual = page.getByTestId('plan-card-annual')
    await page.assertVisible(annual.getByText('€9.99', { exact: true }))

    await browserContext.setExtraHTTPHeaders({ 'CF-IPCountry': 'US' })
    await annual.getByRole('button', { name: 'Choose Pro Annual', exact: true }).click()
    await page.assertVisible(
      page.getByText('The price changed. Review the updated price before continuing.', {
        exact: true,
      })
    )
    await page.assertVisible(annual.getByText('$9.99', { exact: true }))
  })

  test('shows annual subscribers where to check their price when visiting another market', async ({
    visit,
    route,
    browserContext,
  }) => {
    const user = await UserFactory.create()
    await grantProAnnual(user)
    await browserContext.loginAs(user)
    await browserContext.setExtraHTTPHeaders({ 'CF-IPCountry': 'CO' })
    const page = await visit(route('localized.pro_pages.show', { locale: 'en' }))
    const status = page.getByTestId('pro-status-banner')
    await page.assertNotExists(page.getByText('COP 19,900', { exact: true }))
    await page.assertVisible(
      status.getByText('Open “Manage billing” to see your subscription price.', { exact: true })
    )
    await page.assertVisible(page.getByText('COP 59,900', { exact: true }))
  })

  test('opens billing from the annual plan with the keyboard', async ({
    visit,
    route,
    browserContext,
    browser,
    swap,
  }) => {
    // Keep Polar API calls and the hosted billing portal local.
    swap(PolarGatewayService, new FakePolarGatewayService())
    const user = await UserFactory.create()
    await grantProAnnual(user)
    await browserContext.loginAs(user)
    const page = await visit(route('pro_pages.show'))
    await page.setViewportSize({ width: 1025, height: 844 })
    await page.route('https://sandbox.polar.sh/**', (request) =>
      request.fulfill({ contentType: 'text/html', body: 'Mock Polar' })
    )

    const main = page.getByRole('main')
    await page.assertVisible(
      main.getByRole('heading', { name: 'Tienes Fanzines Pro Anual activo', exact: true })
    )
    await page.assertElementsCount(main.getByRole('button'), 2)
    const billing = main.getByRole('button', { name: 'Gestionar facturación', exact: true })
    await page.assertVisible(billing)
    await page.assertVisible(
      main.getByRole('button', {
        name: 'Pasar a Pro de por vida (pago único de 29,99 US$)',
        exact: true,
      })
    )
    await page.getByRole('button', { name: 'Cuenta', exact: true }).focus()
    // Option-Tab includes all controls in macOS WebKit.
    const needsOption = process.platform === 'darwin' && browser.browserType().name() === 'webkit'
    await page.keyboard.press(needsOption ? 'Alt+Tab' : 'Tab')
    await page.assertVisible(billing.and(page.locator(':focus')))
    await page.keyboard.press('Enter')
    await page.waitForURL('https://sandbox.polar.sh/portal/**')
  })

  test('does not reveal Pro billing status when navigating Back to /en/pro after logout', async ({
    visit,
    route,
    browserContext,
  }) => {
    const user = await UserFactory.create()
    await grantProAnnual(user)
    await browserContext.loginAs(user)

    const page = await visit(route('localized.pro_pages.show', { locale: 'en' }))
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.assertVisible(page.getByTestId('pro-status-banner'))
    await page.assertVisible(page.getByTestId('pro-manage-billing-btn'))

    await page.getByRole('button', { name: 'Account', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Log out', exact: true }).click()
    await page.waitForURL((url) => !url.pathname.endsWith('/pro'))

    await page.goBack()
    await page.assertVisible(page.getByTestId('plan-card-free'))
    await page.assertNotExists(page.getByTestId('pro-status-banner'))
    await page.assertNotExists(page.getByTestId('pro-manage-billing-btn'))
  })

  test('shows checkout welcome banner on /en/zines?checkout=success and strips the query without duplicating history', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const user = await UserFactory.create()
    await grantProAnnual(user)
    await browserContext.loginAs(user)

    const page = await visit(`${route('localized.zines.index', { locale: 'en' })}?checkout=success`)

    await page.assertVisible(page.getByTestId('checkout-return-banner'))
    await page.assertTextContains(
      page.getByTestId('checkout-return-banner'),
      'Welcome to Fanzines Pro'
    )
    await page.waitForURL(
      (url) => url.pathname === '/en/zines' && !url.searchParams.has('checkout')
    )

    const locationHref = page.url()
    assert.notInclude(locationHref, 'checkout=success')
    const historyLength = (await page.evaluate('window.history.length')) as number
    assert.isAtMost(historyLength, 2)

    await page.reload()
    await page.assertNotExists(page.getByTestId('checkout-return-banner'))
  })

  test('auto-refreshes /en/zines?checkout=success when a delayed Polar webhook activates Pro', async ({
    visit,
    route,
    browserContext,
  }) => {
    const user = await UserFactory.create()
    await browserContext.loginAs(user)

    const page = await visit(`${route('localized.zines.index', { locale: 'en' })}?checkout=success`)

    await page.assertVisible(page.getByTestId('checkout-return-banner'))
    await page.assertTextContains(
      page.getByTestId('checkout-return-banner'),
      'Waiting for Pro confirmation'
    )

    // Simulate the Polar webhook completing shortly after the browser returned to /zines
    await grantProAnnual(user)

    await page
      .getByTestId('checkout-return-banner')
      .getByText('Welcome to Fanzines Pro', { exact: true })
      .waitFor({ state: 'visible', timeout: 10_000 })
    await page.assertVisible(
      page.getByTestId('zines-plan-badge').getByText('Pro Annual', { exact: true })
    )
    await page.assertVisible(page.getByTestId('zines-manage-billing-btn'))
  })

  test('shows status banner and Manage billing on /en/pro for a lapsed Polar subscriber', async ({
    visit,
    route,
    browserContext,
  }) => {
    const user = await UserFactory.create()
    await grantLapsedProAnnual(user)
    await browserContext.loginAs(user)

    const page = await visit(route('localized.pro_pages.show', { locale: 'en' }))

    await page.assertVisible(page.getByTestId('pro-status-banner'))
    await page.assertVisible(page.getByTestId('pro-manage-billing-btn'))
    await page.assertVisible(page.getByTestId('pro-checkout-annual-btn'))
    await page.assertVisible(page.getByTestId('pro-checkout-once-btn'))
  })

  test('shows Fanzines branding for a Free public reader and hides it for an active Pro public reader', async ({
    visit,
    route,
  }) => {
    const { publication: freePub } = await setupPublishedZine({ title: 'Free Issue' })
    const freePage = await visit(route('published_zines.show', { publicId: freePub.publicId }))
    await freePage.assertVisible(freePage.getByTestId('reader-header-brand'))
    await freePage.assertVisible(freePage.getByTestId('reader-branding-badge'))
    await freePage.assertTitle('Free Issue | Fanzines')

    const { author, publication: proPub } = await setupPublishedZine({ title: 'Pro Issue' })
    await grantProAnnual(author)
    const proPage = await visit(route('published_zines.show', { publicId: proPub.publicId }))
    await proPage.assertVisible(proPage.getByTestId('published-zine-reader'))
    await proPage.assertNotExists(proPage.getByTestId('reader-header-brand'))
    await proPage.assertNotExists(proPage.getByTestId('reader-branding-badge'))
    await proPage.assertTitle('Pro Issue')
  })

  test('opens storage and Pro in separate tabs after hitting the Free image allowance', async (ctx) => {
    useFakeDisk()
    const { route } = ctx
    const page = await openPhotoAtCapacity(ctx)
    await saveToCloud(page)

    await page.assertTextContains(page.getByTestId('cloud-save-status'), 'Image storage full')
    const [library] = await Promise.all([
      page.waitForEvent('popup'),
      page.getByRole('link', { name: 'Manage storage', exact: true }).click(),
    ])
    await library.waitForURL(
      (url) => url.pathname === route('localized.zines.index', { locale: 'en' })
    )
    await library.close()
    const [pro] = await Promise.all([
      page.waitForEvent('popup'),
      page.getByRole('link', { name: 'Upgrade to Pro', exact: true }).click(),
    ])
    await pro.waitForURL(
      (url) => url.pathname === route('localized.pro_pages.show', { locale: 'en' })
    )
    await pro.getByTestId('plan-card-once').waitFor()
    await pro.close()
    await page.assertPath(route('localized.editor', { locale: 'en' }))
    await page.assertVisible(page.getByRole('button', { name: 'Retry cloud save', exact: true }))
  })
})
