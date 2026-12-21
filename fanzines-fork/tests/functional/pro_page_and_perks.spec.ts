import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { urlFor } from '@adonisjs/core/services/url_builder'
import limiter from '@adonisjs/limiter/services/main'
import {
  extractInertiaPageFromHtml,
  grantLapsedProAnnual,
  grantManualCompPro,
  grantProAnnual,
  grantProLifetime,
} from '#tests/helpers/entitlement_fixtures'
import type { ProPageTestProps, PublishedZineReaderTestProps } from '#tests/helpers/types'
import { setupPublishedZine, signInTestUser } from '#tests/helpers/zine_fixtures'

const baseOrigin = `http://${process.env.HOST ?? '127.0.0.1'}:${process.env.PORT}`

test.group('Pro page routing and plan state', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => () => limiter.clear(['memory']))

  test(
    'renders the Pro page for guests in locale "{locale}" with null plan and unencrypted history'
  )
    .with([
      { locale: 'es', isDefault: true },
      { locale: 'en', isDefault: false },
    ])
    .run(async ({ assert }, { locale, isDefault }) => {
      const path = isDefault
        ? urlFor('pro_pages.show')
        : urlFor('localized.pro_pages.show', { locale })
      const res = await fetch(`${baseOrigin}${path}`, {
        headers: { Accept: 'text/html' },
      })

      assert.equal(res.status, 200)
      const page = extractInertiaPageFromHtml<ProPageTestProps>(await res.text())
      assert.equal(page.component, 'pro')
      assert.equal(page.props.locale, locale)
      assert.isNull(page.props.plan)
      assert.notEqual(page.encryptHistory, true)
      assert.exists(page.props.translations['pro.hero.title'])
    })

  test('redirects /es/pro permanently (301) to /pro', async ({ assert }) => {
    const res = await fetch(`${baseOrigin}/es/pro`, { redirect: 'manual' })

    assert.equal(res.status, 301)
    assert.equal(res.headers.get('location'), urlFor('pro_pages.show'))
  })

  test('omits pro.* translations on non-pro pages', async ({ assert }) => {
    const res = await fetch(`${baseOrigin}${urlFor('home')}`, {
      headers: { Accept: 'text/html' },
    })

    assert.equal(res.status, 200)
    const page = extractInertiaPageFromHtml<{ translations: Record<string, string> }>(
      await res.text()
    )
    assert.isUndefined(page.props.translations['pro.hero.title'])
  })

  test('encrypts history and exposes Free plan with canManageBilling false for signed-in Free users', async ({
    assert,
  }) => {
    const { headers } = await signInTestUser(baseOrigin, 'pro-page-free@example.com')

    const res = await fetch(
      `${baseOrigin}${urlFor('localized.pro_pages.show', { locale: 'en' })}`,
      {
        headers: { Cookie: headers.Cookie, Accept: 'text/html' },
      }
    )

    assert.equal(res.status, 200)
    const page = extractInertiaPageFromHtml<ProPageTestProps>(await res.text())
    assert.equal(page.component, 'pro')
    assert.equal(page.encryptHistory, true)
    assert.equal(page.props.plan?.plan, 'free')
    assert.equal(page.props.plan?.isPro, false)
    assert.equal(page.props.plan?.canManageBilling, false)
  })

  test('exposes canManageBilling true for Polar Pro Annual users on /pro', async ({ assert }) => {
    const { user, headers } = await signInTestUser(baseOrigin, 'pro-page-annual@example.com')
    await grantProAnnual(user)

    const res = await fetch(
      `${baseOrigin}${urlFor('localized.pro_pages.show', { locale: 'en' })}`,
      {
        headers: { Cookie: headers.Cookie, Accept: 'text/html' },
      }
    )

    assert.equal(res.status, 200)
    const page = extractInertiaPageFromHtml<ProPageTestProps>(await res.text())
    assert.equal(page.encryptHistory, true)
    assert.equal(page.props.plan?.plan, 'pro')
    assert.equal(page.props.plan?.isPro, true)
    assert.equal(page.props.plan?.billingKind, 'annual')
    assert.equal(page.props.plan?.canManageBilling, true)
  })

  test('exposes canManageBilling true for Polar Pro Lifetime users on /pro', async ({ assert }) => {
    const { user, headers } = await signInTestUser(baseOrigin, 'pro-page-lifetime@example.com')
    await grantProLifetime(user)

    const res = await fetch(
      `${baseOrigin}${urlFor('localized.pro_pages.show', { locale: 'en' })}`,
      {
        headers: { Cookie: headers.Cookie, Accept: 'text/html' },
      }
    )

    assert.equal(res.status, 200)
    const page = extractInertiaPageFromHtml<ProPageTestProps>(await res.text())
    assert.equal(page.encryptHistory, true)
    assert.equal(page.props.plan?.plan, 'pro')
    assert.equal(page.props.plan?.isPro, true)
    assert.equal(page.props.plan?.billingKind, 'lifetime')
    assert.equal(page.props.plan?.canManageBilling, true)
  })

  test('exposes expired Free status with canManageBilling true for lapsed Polar Pro users on /pro', async ({
    assert,
  }) => {
    const { user, headers } = await signInTestUser(baseOrigin, 'pro-page-lapsed@example.com')
    await grantLapsedProAnnual(user)

    const res = await fetch(
      `${baseOrigin}${urlFor('localized.pro_pages.show', { locale: 'en' })}`,
      {
        headers: { Cookie: headers.Cookie, Accept: 'text/html' },
      }
    )

    assert.equal(res.status, 200)
    const page = extractInertiaPageFromHtml<ProPageTestProps>(await res.text())
    assert.equal(page.encryptHistory, true)
    assert.equal(page.props.plan?.plan, 'free')
    assert.equal(page.props.plan?.isPro, false)
    assert.equal(page.props.plan?.status, 'expired')
    assert.equal(page.props.plan?.canManageBilling, true)
  })

  test('exposes canManageBilling false for manually-comped Pro users on {label}')
    .with([
      { label: '/pro', route: 'localized.pro_pages.show' as const },
      { label: '/zines', route: 'localized.zines.index' as const },
    ])
    .run(async ({ assert }, { route }) => {
      const { user, headers } = await signInTestUser(baseOrigin, 'pro-page-manual@example.com')
      await grantManualCompPro(user)

      const res = await fetch(`${baseOrigin}${urlFor(route, { locale: 'en' })}`, {
        headers: { Cookie: headers.Cookie, Accept: 'text/html' },
      })

      assert.equal(res.status, 200)
      const page = extractInertiaPageFromHtml<{
        plan?: { isPro: boolean; canManageBilling: boolean }
      }>(await res.text())
      assert.equal(page.props.plan?.isPro, true)
      assert.equal(page.props.plan?.canManageBilling, false)
    })
})

test.group('Unbranded public reader perk', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => () => limiter.clear(['memory']))

  test('sets hideBranding to false for a Free author and keeps Fanzines in page title', async ({
    assert,
  }) => {
    const { publication } = await setupPublishedZine({ title: 'Free Issue' })

    const res = await fetch(
      `${baseOrigin}${urlFor('published_zines.show', { publicId: publication.publicId })}`,
      { headers: { Accept: 'text/html' } }
    )

    assert.equal(res.status, 200)
    const html = await res.text()
    const page = extractInertiaPageFromHtml<PublishedZineReaderTestProps>(html)
    assert.equal(page.component, 'zines/show')
    assert.equal(page.props.hideBranding, false)
    assert.include(html, 'Free Issue | Fanzines')
    assert.match(html, /<meta\s+name="description"\s+content="[^"]*fanzines\.app[^"]*"/i)
    assert.match(html, /<meta\s+property="og:description"\s+content="[^"]*fanzines\.app[^"]*"/i)
  })

  test('sets hideBranding to true for an active Pro Annual author and omits Fanzines from title and meta descriptions', async ({
    assert,
  }) => {
    const { author, publication } = await setupPublishedZine({ title: 'Annual Issue' })
    await grantProAnnual(author)

    const res = await fetch(
      `${baseOrigin}${urlFor('published_zines.show', { publicId: publication.publicId })}`,
      { headers: { Accept: 'text/html' } }
    )

    assert.equal(res.status, 200)
    const html = await res.text()
    const page = extractInertiaPageFromHtml<PublishedZineReaderTestProps>(html)
    assert.equal(page.props.hideBranding, true)
    assert.notInclude(html, 'Annual Issue | Fanzines')
    assert.match(html, /<meta\s+name="description"\s+content="Annual Issue"/i)
    assert.match(html, /<meta\s+property="og:description"\s+content="Annual Issue"/i)
  })

  test('never exposes billing metadata fields in public reader page props', async ({ assert }) => {
    const { author, publication } = await setupPublishedZine({ title: 'Private Billing Issue' })
    await grantProAnnual(author)

    const res = await fetch(
      `${baseOrigin}${urlFor('published_zines.show', { publicId: publication.publicId })}`,
      { headers: { Accept: 'text/html' } }
    )

    assert.equal(res.status, 200)
    const page = extractInertiaPageFromHtml<PublishedZineReaderTestProps>(await res.text())
    const propKeys = new Set([...Object.keys(page.props), ...Object.keys(page.props.publication)])
    const leaked = [
      'plan',
      'isPro',
      'billingKind',
      'status',
      'canManageBilling',
      'provider',
      'providerCustomerId',
      'providerSubscriptionId',
      'providerOrderId',
      'currentPeriodEnd',
      'cancelAtPeriodEnd',
      'entitlement',
    ].filter((key) => propKeys.has(key))

    assert.deepEqual(leaked, [])
  })

  test('falls back to the default locale when a publication stores an inherited object property name as locale', async ({
    assert,
  }) => {
    const { publication } = await setupPublishedZine({ title: 'Prototype Locale Issue' })
    await publication.merge({ locale: 'toString' }).save()

    const res = await fetch(
      `${baseOrigin}${urlFor('published_zines.show', { publicId: publication.publicId })}`,
      { headers: { Accept: 'text/html' } }
    )

    assert.equal(res.status, 200)
    const html = await res.text()
    const page = extractInertiaPageFromHtml<PublishedZineReaderTestProps & { locale: string }>(html)
    assert.equal(page.props.locale, 'es')
    assert.include(html, '/images/og-fanzines.png')
    assert.notInclude(html, 'og-fanzines-toString')
  })
})
