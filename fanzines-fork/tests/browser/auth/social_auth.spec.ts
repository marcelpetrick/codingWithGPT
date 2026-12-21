import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { useFakeGoogleOAuth } from '#tests/helpers/fake_google_oauth'

test.group('Google social authentication', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('redirects guests from login to Google OAuth authorization endpoint', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.sessions.create', { locale: 'en' }))
    let redirectedUrl = ''

    await page.route('https://accounts.google.com/**', async (intercepted) => {
      redirectedUrl = intercepted.request().url()
      await intercepted.fulfill({ status: 200, body: 'Google OAuth stub' })
    })

    await page.getByRole('button', { name: 'Continue with Google', exact: true }).click()
    await page.waitForURL('https://accounts.google.com/**')

    assert.include(redirectedUrl, 'https://accounts.google.com/o/oauth2/v2/auth')
    assert.include(redirectedUrl, 'client_id=test-google-client-id')
    assert.include(redirectedUrl, encodeURIComponent('/oauth/google/callback'))
  })

  test('persists a new user and linked Google identity on signup', async ({ visit, route, db }) => {
    useFakeGoogleOAuth({
      user: {
        id: 'google-new-1',
        name: 'Ada Zine',
        email: 'ada@example.com',
        emailVerificationState: 'verified',
      },
    })

    const page = await visit(route('localized.accounts.create', { locale: 'en' }))
    await page.getByRole('button', { name: 'Continue with Google', exact: true }).click()
    await page.assertPath(route('localized.home', { locale: 'en' }))
    await page.assertVisible(page.getByRole('button', { name: 'Account', exact: true }))

    await db.assertHas('users', { email: 'ada@example.com', full_name: 'Ada Zine' })
    await db.assertHas('social_identities', {
      provider: 'google',
      provider_user_id: 'google-new-1',
      email: 'ada@example.com',
    })
  })

  test('logs in a returning Google user without creating a duplicate account', async ({
    visit,
    route,
    db,
  }) => {
    const existing = await UserFactory.merge({
      fullName: 'Returning Maker',
      email: 'returning@example.com',
    }).create()

    const socialUser = useFakeGoogleOAuth({
      user: {
        id: 'google-returning-1',
        name: 'Returning Maker',
        email: 'returning@example.com',
        emailVerificationState: 'verified',
      },
    })

    await existing.linkSocialIdentity('google', socialUser)

    const page = await visit(route('localized.sessions.create', { locale: 'en' }))
    await page.getByRole('button', { name: 'Continue with Google', exact: true }).click()

    await page.assertPath(route('localized.home', { locale: 'en' }))
    await page.assertVisible(page.getByRole('button', { name: 'Account', exact: true }))
    await db.assertCount('users', 1)
  })

  test('refuses sign-in when Google email belongs to an unlinked existing user', async ({
    visit,
    route,
    db,
  }) => {
    await UserFactory.merge({ email: 'taken@example.com' }).create()

    useFakeGoogleOAuth({
      user: {
        id: 'google-collision-1',
        name: 'Other Person',
        email: 'taken@example.com',
        emailVerificationState: 'verified',
      },
    })

    const page = await visit(route('localized.sessions.create', { locale: 'en' }))
    await page.getByRole('button', { name: 'Continue with Google', exact: true }).click()

    await page.assertPath(route('localized.sessions.create', { locale: 'en' }))
    await page.assertVisible(
      page.getByText('An account with this email address already exists.', { exact: true })
    )
    await db.assertCount('users', 1)
    await db.assertEmpty('social_identities')
  })

  test('refuses signup when Google email is not verified', async ({ visit, route, db }) => {
    useFakeGoogleOAuth({
      user: {
        id: 'google-unverified-1',
        name: 'Unverified User',
        email: 'unverified@example.com',
        emailVerificationState: 'unverified',
      },
    })

    const page = await visit(route('localized.accounts.create', { locale: 'en' }))
    await page.getByRole('button', { name: 'Continue with Google', exact: true }).click()

    await page.assertPath(route('localized.sessions.create', { locale: 'en' }))
    await page.assertVisible(
      page.getByText('Your Google account must have a verified email address.', { exact: true })
    )
    await db.assertEmpty('users')
  })

  test('flashes an error and strips OAuth query params on {label}')
    .with([
      {
        label: 'cancelled Google consent',
        oauth: {
          accessDenied: true,
          callbackQuery: 'error=access_denied&state=secret-state&code=secret-code',
        },
        message: 'You cancelled the Google sign-in.',
      },
      {
        label: 'OAuth state mismatch',
        oauth: {
          stateMisMatch: true,
          callbackQuery: 'state=tampered-state&code=secret-code',
        },
        message: 'Your sign-in session expired. Please try again.',
      },
      {
        label: 'Google provider error',
        oauth: {
          hasError: true,
          callbackQuery: 'error=server_error&state=secret-state',
        },
        message: 'We could not complete the Google sign-in. Please try again.',
      },
    ])
    .run(async ({ visit, route, assert }, { oauth, message }) => {
      useFakeGoogleOAuth(oauth)

      const page = await visit(route('localized.sessions.create', { locale: 'en' }))
      await page.getByRole('button', { name: 'Continue with Google', exact: true }).click()

      await page.assertPath(route('localized.sessions.create', { locale: 'en' }))
      assert.equal(new URL(page.url()).search, '')
      await page.assertVisible(page.getByText(message, { exact: true }))
      await page.assertVisible(
        page.getByRole('button', { name: 'Continue with Google', exact: true })
      )
    })

  test('redirects authenticated users away from login and signup', async ({
    visit,
    route,
    browserContext,
  }) => {
    const user = await UserFactory.create()
    await browserContext.loginAs(user)

    const loginPage = await visit(route('localized.sessions.create', { locale: 'en' }))
    await loginPage.assertPath(route('localized.home', { locale: 'en' }))

    const signupPage = await visit(route('localized.accounts.create', { locale: 'en' }))
    await signupPage.assertPath(route('localized.home', { locale: 'en' }))
  })

  test('logs out an authenticated user from the {menu} button on the homepage')
    .with([
      { menu: 'Account', width: 1280, height: 800 },
      { menu: 'Menu', width: 390, height: 844 },
    ])
    .run(async ({ visit, route, browserContext }, { menu, width, height }) => {
      const user = await UserFactory.create()
      await browserContext.loginAs(user)

      const page = await visit(route('localized.home', { locale: 'en' }))
      await page.setViewportSize({ width, height })
      await page.assertVisible(
        page.getByRole('banner').getByRole('link', { name: 'My fanzines', exact: true })
      )
      await page.getByRole('button', { name: menu, exact: true }).click()
      await page.getByRole('menuitem', { name: 'Log out', exact: true }).click()

      await page.assertVisible(page.getByRole('link', { name: 'Log in', exact: true }))
      await page.assertVisible(page.getByText('You have been logged out.', { exact: true }))
    })
})
