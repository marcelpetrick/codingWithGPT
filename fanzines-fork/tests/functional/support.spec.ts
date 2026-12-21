import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { urlFor } from '@adonisjs/core/services/url_builder'
import limiter from '@adonisjs/limiter/services/main'
import { extractInertiaPageFromHtml } from '#tests/helpers/entitlement_fixtures'
import { extractSessionCookies, interceptPosthogSupport } from '#tests/helpers/posthog_support'
import type { SupportPageTestProps } from '#tests/helpers/types'

const baseOrigin = `http://${process.env.HOST ?? '127.0.0.1'}:${process.env.PORT}`

test.group('Support page and submission routes', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => () => limiter.clear(['memory']))

  test(
    'renders the support page in locale "{locale}" with localized translations and safe query props'
  )
    .with([
      { locale: 'es', isDefault: true, topic: 'export', from: 'editor' },
      { locale: 'en', isDefault: false, topic: 'billing', from: 'pro' },
      { locale: 'fr', isDefault: false, topic: 'save', from: 'editor' },
      { locale: 'pt-br', isDefault: false, topic: 'bug', from: 'footer' },
    ])
    .run(async ({ assert }, { locale, isDefault, topic, from }) => {
      const path = isDefault
        ? urlFor('support_messages.create', [], { qs: { topic, from } })
        : urlFor('localized.support_messages.create', { locale }, { qs: { topic, from } })
      const res = await fetch(`${baseOrigin}${path}`, {
        headers: { Accept: 'text/html' },
      })

      assert.equal(res.status, 200)
      const page = extractInertiaPageFromHtml<SupportPageTestProps>(await res.text())
      assert.equal(page.component, 'support')
      assert.equal(page.props.locale, locale)
      assert.equal(page.props.initialTopic, topic)
      assert.equal(page.props.source, from)
      assert.exists(page.props.translations['support.hero.title'])
      assert.exists(page.props.translations['support.faq.items.printing.question'])
    })

  test('ignores unknown topic and source query parameters instead of echoing or failing', async ({
    assert,
  }) => {
    const res = await fetch(
      `${baseOrigin}/en/support?topic=draft-secret&from=https://private.example/z/123`,
      { headers: { Accept: 'text/html' } }
    )

    assert.equal(res.status, 200)
    const page = extractInertiaPageFromHtml<SupportPageTestProps>(await res.text())
    assert.isNull(page.props.initialTopic)
    assert.isNull(page.props.source)
  })

  test('omits support.* translations on unrelated pages', async ({ assert }) => {
    const res = await fetch(`${baseOrigin}${urlFor('home')}`, {
      headers: { Accept: 'text/html' },
    })

    assert.equal(res.status, 200)
    const page = extractInertiaPageFromHtml<{ translations: Record<string, string> }>(
      await res.text()
    )
    assert.isUndefined(page.props.translations['support.hero.title'])
  })

  test('redirects localized support alias "{fromPath}" permanently (301) to "{expectedLocation}"')
    .with([
      { fromPath: '/soporte', expectedLocation: '/support' },
      { fromPath: '/es/support', expectedLocation: '/support' },
      { fromPath: '/es/soporte', expectedLocation: '/support' },
      { fromPath: '/fr/aide', expectedLocation: '/fr/support' },
      { fromPath: '/pt-br/suporte', expectedLocation: '/pt-br/support' },
    ])
    .run(async ({ assert }, { fromPath, expectedLocation }) => {
      const res = await fetch(`${baseOrigin}${fromPath}`, { redirect: 'manual' })

      assert.equal(res.status, 301)
      assert.equal(res.headers.get('location'), expectedLocation)
    })

  test('silently drops honeypot submissions without calling PostHog Support', async ({
    assert,
  }) => {
    const captured = interceptPosthogSupport()
    const initialRes = await fetch(`${baseOrigin}/support`)
    const { cookieHeader, xsrfToken } = extractSessionCookies(initialRes)

    const postRes = await fetch(`${baseOrigin}/support`, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'text/html',
        'Cookie': cookieHeader,
        'X-XSRF-TOKEN': xsrfToken,
        'Referer': `${baseOrigin}/support`,
      },
      body: JSON.stringify({
        topic: 'bug',
        email: 'bot@example.com',
        message: 'Buy cheap backlinks at example.invalid right now.',
        website: 'https://spam.invalid',
      }),
    })

    assert.equal(postRes.status, 302)
    assert.equal(postRes.headers.get('location'), '/support')
    assert.lengthOf(captured.tickets, 0)
  })

  test('rejects invalid support payloads with 422 JSON validation errors', async ({ assert }) => {
    const captured = interceptPosthogSupport()
    const initialRes = await fetch(`${baseOrigin}/en/support`)
    const { cookieHeader, xsrfToken } = extractSessionCookies(initialRes)

    const postRes = await fetch(`${baseOrigin}/en/support`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Cookie': cookieHeader,
        'X-XSRF-TOKEN': xsrfToken,
      },
      body: JSON.stringify({
        topic: 'invalid-topic',
        email: 'not-an-email',
        message: 'too short',
      }),
    })

    assert.equal(postRes.status, 422)
    const body = (await postRes.json()) as { errors: Array<{ field: string }> }
    const fields = body.errors.map((item) => item.field)
    assert.includeMembers(fields, ['topic', 'email', 'message'])
    assert.lengthOf(captured.tickets, 0)
  })

  test('limits support email to five requests per {scope}')
    .with([{ scope: 'recipient' }, { scope: 'IP' }])
    .run(async ({ assert }, { scope }) => {
      const { tickets } = interceptPosthogSupport()
      const initialRes = await fetch(`${baseOrigin}/en/support`)
      const { cookieHeader, xsrfToken } = extractSessionCookies(initialRes)

      for (let attempt = 1; attempt <= 6; attempt++) {
        const res = await fetch(`${baseOrigin}/en/support`, {
          method: 'POST',
          redirect: 'manual',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'Cookie': cookieHeader,
            'X-XSRF-TOKEN': xsrfToken,
            'X-Forwarded-For': scope === 'recipient' ? `203.0.113.${attempt}` : '203.0.113.1',
          },
          body: JSON.stringify({
            topic: 'idea',
            email:
              scope === 'IP'
                ? `maker${attempt}@example.com`
                : attempt === 6
                  ? 'Maker@example.com'
                  : 'maker@example.com',
            message: `Support test message number ${attempt} with enough detail.`,
          }),
        })
        assert.equal(res.status, attempt <= 5 ? 302 : 429)
      }

      assert.lengthOf(tickets, 5)
    })
})
