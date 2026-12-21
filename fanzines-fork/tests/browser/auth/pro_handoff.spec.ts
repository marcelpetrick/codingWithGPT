import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { urlFor } from '@adonisjs/core/services/url_builder'
import { UserFactory } from '#database/factories/user_factory'
import PolarGatewayService from '#services/polar_gateway_service'
import { useFakeGoogleOAuth } from '#tests/helpers/fake_google_oauth'
import { FakePolarGatewayService } from '#tests/helpers/fake_polar_gateway'

test.group('Guest Pro plan handoff', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('opens {plan} checkout only after confirmation on the selected card')
    .with([
      {
        plan: 'annual',
        name: 'Pro Annual',
        viewport: { width: 1280, height: 800 },
      },
      {
        plan: 'once',
        name: 'Pro Lifetime',
        viewport: { width: 390, height: 844 },
      },
    ])
    .run(async ({ visit, route, assert, swap }, { plan, name, viewport }) => {
      // Keep the Polar API and hosted checkout entirely local.
      swap(PolarGatewayService, new FakePolarGatewayService())
      const identity = useFakeGoogleOAuth({ callbackQuery: 'code=private&state=private' })
      if (plan === 'once') {
        const user = await UserFactory.merge({ email: identity.email! }).create()
        await user.linkSocialIdentity('google', identity)
      }

      const pro = route('localized.pro_pages.show', { locale: 'en' })
      const page = await visit(pro)
      await page.setViewportSize(viewport)
      await page.route('https://sandbox.polar.sh/**', (request) =>
        request.fulfill({ contentType: 'text/html', body: 'Mock checkout' })
      )
      const checkouts: { path: string; plan: string }[] = []
      page.on('request', (request) => {
        const path = new URL(request.url()).pathname
        if (request.method() !== 'POST' || !path.endsWith('/billing/checkout')) return
        checkouts.push({ path, plan: request.postDataJSON().plan })
      })
      await page.getByRole('link', { name: `Sign up for ${name}`, exact: true }).click()
      await page.assertPath(route('localized.accounts.create', { locale: 'en' }))
      const review = page.getByText(`After signing in, you can review ${name} before checkout.`, {
        exact: true,
      })
      await page.assertVisible(review)
      if (plan === 'once') {
        await page.getByRole('link', { name: 'Log in', exact: true }).click()
        await page.assertPath(route('localized.sessions.create', { locale: 'en' }))
        await page.assertVisible(review)
      }

      await page.getByRole('button', { name: 'Continue with Google', exact: true }).click()
      await page.assertPath(pro)
      assert.equal(new URL(page.url()).search, '')
      const card = page.getByTestId(`plan-card-${plan}`)
      await page.assertVisible(card.getByText('Selected', { exact: true }))
      const confirm = card.getByRole('button', { name: 'Continue to checkout', exact: true })
      await page.assertVisible(confirm)
      await page.locator('article[aria-current="true"]:focus').waitFor({ timeout: 5000 })
      assert.isEmpty(checkouts)

      await confirm.click()
      await page.waitForURL('https://sandbox.polar.sh/checkout/**')
      assert.deepEqual(checkouts, [
        { path: urlFor.post('localized.billing_checkouts.store', { locale: 'en' }).url, plan },
      ])
    })

  test('keeps the choice across language and account switches and returns to unprefixed Pro', async ({
    visit,
    route,
  }) => {
    useFakeGoogleOAuth()
    const page = await visit(route('localized.pro_pages.show', { locale: 'en' }))
    await page.getByRole('link', { name: 'Sign up for Pro Annual', exact: true }).click()
    await page.assertPath(route('localized.accounts.create', { locale: 'en' }))
    await page.getByRole('link', { name: 'Log in', exact: true }).click()
    await page.assertPath(route('localized.sessions.create', { locale: 'en' }))
    await page.getByRole('button', { name: 'Language: English', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Español', exact: true }).click()
    await page.assertPath(route('sessions.create'))
    await page.getByRole('link', { name: 'Crear cuenta', exact: true }).click()
    await page.assertPath(route('accounts.create'))
    await page.getByRole('button', { name: 'Continuar con Google', exact: true }).click()
    await page.assertPath(route('pro_pages.show'))
    await page.assertVisible(
      page.getByTestId('plan-card-annual').getByText('Elegido', { exact: true })
    )
    await page.reload()
    await page.assertNotExists(page.getByText('Elegido', { exact: true }))
  })

  test('opening a French login tab during Google consent keeps the original Pro locale', async ({
    visit,
    route,
    browserContext,
  }) => {
    useFakeGoogleOAuth()
    const pro = route('localized.pro_pages.show', { locale: 'en' })
    const page = await visit(pro)
    await page.getByRole('link', { name: 'Sign up for Pro Annual', exact: true }).click()
    const callback = route('social_auth.callback', { provider: 'google' })
    await browserContext.route(
      `**${callback}`,
      (request) => request.fulfill({ contentType: 'text/html', body: 'Google consent' }),
      { times: 1 }
    )
    await page.getByRole('button', { name: 'Continue with Google', exact: true }).click()
    await page.assertPath(callback)

    await visit(route('localized.sessions.create', { locale: 'fr' }))
    await page.reload()
    await page.assertPath(pro)
    await page.assertVisible(
      page.getByTestId('plan-card-annual').getByText('Selected', { exact: true })
    )

    const nextCallback = await visit(callback)
    await nextCallback.assertPath(route('home'))
  })

  test('cancelling consent drops the plan before a normal login', async ({ visit, route }) => {
    const google = { accessDenied: true }
    useFakeGoogleOAuth(google)
    const page = await visit(route('localized.pro_pages.show', { locale: 'en' }))
    await page.getByRole('link', { name: 'Sign up for Pro Lifetime', exact: true }).click()
    const signIn = page.getByRole('button', { name: 'Continue with Google', exact: true })
    await signIn.click()
    await page.assertVisible(page.getByText('You cancelled the Google sign-in.', { exact: true }))
    google.accessDenied = false
    await signIn.click()
    await page.assertPath(route('localized.home', { locale: 'en' }))
  })

  test('a new login supersedes an abandoned Pro sign-in', async ({
    visit,
    route,
    browserContext,
  }) => {
    useFakeGoogleOAuth()
    const page = await visit(route('pro_pages.show'))
    await page.getByRole('link', { name: 'Crear cuenta para Pro Anual', exact: true }).click()
    const callback = route('social_auth.callback', { provider: 'google' })
    await browserContext.route(
      `**${callback}`,
      (request) => request.fulfill({ contentType: 'text/html', body: 'OAuth interrupted' }),
      { times: 1 }
    )
    await page.getByRole('button', { name: 'Continuar con Google', exact: true }).click()
    await page.assertPath(callback)

    const login = await visit(route('sessions.create'))
    await login.getByRole('button', { name: 'Continuar con Google', exact: true }).click()
    await login.assertPath(route('home'))
  })

  test('ignores unknown plans and arbitrary return URLs on the signup page', async ({
    visit,
    route,
  }) => {
    useFakeGoogleOAuth()
    const page = await visit(`${route('accounts.create')}?plan=other&next=https://example.com`)
    await page.getByRole('button', { name: 'Continuar con Google', exact: true }).click()
    await page.assertPath(route('home'))
  })

  test('keeps the intended zines page for an ordinary login', async ({ visit, route }) => {
    useFakeGoogleOAuth()
    const zines = route('localized.zines.index', { locale: 'fr' })
    const page = await visit(zines)
    await page.getByRole('button', { name: 'Continuer avec Google', exact: true }).click()
    await page.assertPath(zines)
  })
})
