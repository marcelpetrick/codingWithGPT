import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { useFakeGoogleOAuth } from '#tests/helpers/fake_google_oauth'
import { captureBrowserAnalytics } from '#tests/helpers/browser_analytics'

test.group('PostHog persistence', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(({ context }) =>
    context.browserContext.initiateSession({ domain: process.env.HOST })
  )

  test('requests a person profile for guest pageviews without identifying an account', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const { received } = await captureBrowserAnalytics(browserContext)
    await visit(route('localized.home', { locale: 'en' }))
    const guest = await received('$pageview')
    assert.isFalse(guest.$is_identified)
    assert.isTrue(guest.$process_person_profile)
  })

  test('captures editor clicks for heatmaps', async ({ visit, route, browserContext, assert }) => {
    const { received } = await captureBrowserAnalytics(browserContext)
    await browserContext.route('**/ingest/array/*/config*', (request) => {
      const origin = new URL(request.request().url()).origin
      return request.fulfill({
        json: {
          heatmaps: {
            captureMode: 'url_allowlist',
            urlAllowlist: [`${origin}/*/editor`, `${origin}/editor`],
          },
        },
      })
    })
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await received('$pageview')
    await page.getByTestId('editor-file-menu').click()
    const heatmap = await received('$$heatmap')
    const data = heatmap.$heatmap_data as Record<string, { type: string; x: number; y: number }[]>
    const click = data[page.url()].find((point) => point.type === 'click')
    assert.isNumber(click?.x)
    assert.isNumber(click?.y)
  })

  test('keeps element text and attributes out of editor click events', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const { received } = await captureBrowserAnalytics(browserContext)
    await browserContext.route('**/ingest/array/*/config*', (request) =>
      request.fulfill({ json: { autocapture_opt_out: false } })
    )
    const page = await visit(route('editor'))
    await received('$pageview')
    await page.getByTestId('editor-file-menu').click()
    const click = await received('$autocapture')
    assert.equal(click.$event_type, 'click')
    const elements = click.$elements as Record<string, unknown>[]
    assert.isNotEmpty(elements)
    for (const element of elements) {
      assert.isString(element.tag_name)
      assert.notProperty(element, '$el_text')
      assert.isFalse(Object.keys(element).some((key) => key.startsWith('attr__')))
    }
  })

  test('sends session recordings through the analytics proxy when replay is enabled', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    await captureBrowserAnalytics(browserContext)
    await browserContext.route('**/ingest/array/*/config*', (request) =>
      request.fulfill({ json: { sessionRecording: { endpoint: '/s/' } } })
    )
    await browserContext.route('**/ingest/static/**/lazy-recorder.js*', (request) =>
      request.fulfill({ path: app.makePath('node_modules/posthog-js/dist/lazy-recorder.js') })
    )
    // The recorder holds uploads until it observes an interaction after loading.
    const [, page] = await Promise.all([
      browserContext.waitForEvent('requestfinished', {
        predicate: (request) => new URL(request.url()).pathname.endsWith('/lazy-recorder.js'),
        timeout: 15000,
      }),
      visit(route('localized.home', { locale: 'en' })),
    ])
    const snapshot = browserContext.waitForEvent('response', {
      predicate(response) {
        if (new URL(response.url()).pathname !== '/ingest/s/') return false
        const event = response.request().postDataJSON()
        // The SDK can send viewport metadata before the first full DOM snapshot.
        return (
          event.event === '$snapshot' &&
          event.properties.$snapshot_data.some((entry: { type: number }) => entry.type === 2)
        )
      },
      timeout: 15000,
    })
    await page.getByRole('link', { name: 'Log in', exact: true }).first().hover()
    const response = await snapshot
    assert.isTrue(response.ok())
  })

  test('keeps the anonymous ID in local storage and a cookie across reloads', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const { events, received } = await captureBrowserAnalytics(browserContext)
    const page = await visit(route('localized.home', { locale: 'en' }))
    const first = await received('$pageview')
    assert.isString(first.distinct_id)
    const key = 'ph_phc_test_posthog'
    await page.assertCookie(key)
    const cookies = await browserContext.cookies()
    const cookie = cookies.find(({ name }) => name === key)
    assert.equal(JSON.parse(decodeURIComponent(cookie!.value)).distinct_id, first.distinct_id)
    const stored = await page.evaluate((name) => localStorage.getItem(name), key)
    assert.equal(JSON.parse(stored!).distinct_id, first.distinct_id)

    events.length = 0
    await page.reload()
    const next = await received('$pageview')
    assert.equal(next.distinct_id, first.distinct_id)
  })

  test('links the anonymous ID to the account across Google sign-in', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    useFakeGoogleOAuth()
    const { events, received } = await captureBrowserAnalytics(browserContext)
    const page = await visit(route('localized.accounts.create', { locale: 'en' }))
    const guest = await received('$pageview')

    events.length = 0
    await page.getByRole('button', { name: 'Continue with Google', exact: true }).click()
    const identity = await received('$identify')
    const signedIn = await received('$pageview')
    assert.equal(identity.$anon_distinct_id, guest.distinct_id)
    assert.equal(identity.distinct_id, signedIn.distinct_id)
    assert.isTrue(signedIn.$is_identified)
  })

  test('clears the stored account before the next pageview on logout from {pageName}')
    .with([{ pageName: 'home' }, { pageName: 'dashboard' }])
    .run(async ({ visit, route, browserContext, assert }, { pageName }) => {
      const user = await UserFactory.create()
      await browserContext.loginAs(user)
      const { events, received } = await captureBrowserAnalytics(browserContext)
      const page = await visit(
        route(pageName === 'home' ? 'localized.home' : 'localized.zines.index', { locale: 'en' })
      )
      const signedIn = await received('$pageview')
      assert.strictEqual(signedIn.distinct_id, String(user.id))
      const key = 'ph_phc_test_posthog'
      await page.assertCookie(key)
      events.length = 0

      await page.getByRole('button', { name: 'Account', exact: true }).click()
      await page.getByRole('menuitem', { name: 'Log out', exact: true }).click()
      const login = page.getByRole('link', { name: 'Log in', exact: true })
      await page.assertVisible(login)

      // Logging out on home replaces the same URL. Check storage before another visit.
      await page.waitForFunction(
        (name) => {
          const stored = JSON.parse(localStorage.getItem(name) ?? 'null')
          return stored?.$user_state === 'anonymous'
        },
        key,
        { timeout: 5000 }
      )
      await page.assertCookie(key)
      const cookies = await browserContext.cookies()
      const cookie = cookies.find(({ name }) => name === key)
      const cookieId = JSON.parse(decodeURIComponent(cookie!.value)).distinct_id
      const stored = await page.evaluate((name) => localStorage.getItem(name), key)
      assert.notEqual(cookieId, signedIn.distinct_id)
      assert.equal(JSON.parse(stored!).distinct_id, cookieId)

      if (pageName === 'home') await login.click()
      const guest = await received('$pageview')
      assert.isFalse(guest.$is_identified)
      assert.strictEqual(guest.distinct_id, cookieId)
    })

  test('drops the stored account before the first pageview after session expiry', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const user = await UserFactory.create()
    await browserContext.loginAs(user)
    const { events, received } = await captureBrowserAnalytics(browserContext)
    const page = await visit(route('localized.home', { locale: 'en' }))
    const signedIn = await received('$pageview')
    assert.strictEqual(signedIn.distinct_id, String(user.id))

    await browserContext.clearCookies({ name: 'adonis-session' })
    events.length = 0
    await page.reload()
    const guest = await received('$pageview')
    assert.isFalse(guest.$is_identified)
    assert.notEqual(guest.distinct_id, signedIn.distinct_id)
  })
})
