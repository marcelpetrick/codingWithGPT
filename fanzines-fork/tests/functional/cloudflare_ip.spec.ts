import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { urlFor } from '@adonisjs/core/services/url_builder'
import limiter from '@adonisjs/limiter/services/main'
import { cloudflareConfig } from '#config/app'
import posthogConfig from '#config/posthog'
import env from '#start/env'
import { setupPublishedZine } from '#tests/helpers/zine_fixtures'

const baseUrl = `http://${env.get('HOST')}:${env.get('PORT')}`

test.group('Cloudflare visitor IP in PostHog proxy', (group) => {
  const originalFetch = globalThis.fetch
  const capturedHeaders: Headers[] = []

  group.each.setup(() => {
    const originalTrust = cloudflareConfig.trustHeaders
    const originalToken = posthogConfig.projectToken
    const originalHost = posthogConfig.host
    const originalAssetsHost = posthogConfig.assetsHost

    capturedHeaders.length = 0
    posthogConfig.projectToken = 'phc_test'
    posthogConfig.host = 'https://us.i.posthog.com'
    posthogConfig.assetsHost = 'https://us-assets.i.posthog.com'
    globalThis.fetch = async (_input, init) => {
      capturedHeaders.push(new Headers(init?.headers))
      return new Response(JSON.stringify({ status: 1 }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }

    return () => {
      cloudflareConfig.trustHeaders = originalTrust
      posthogConfig.projectToken = originalToken
      posthogConfig.host = originalHost
      posthogConfig.assetsHost = originalAssetsHost
      globalThis.fetch = originalFetch
    }
  })

  test(
    'forwards validated CF-Connecting-IP ({label}) instead of the proxy IP when Cloudflare headers are trusted'
  )
    .with([
      { label: 'IPv4', cfConnectingIp: '203.0.113.42', expectedIp: '203.0.113.42' },
      { label: 'trimmed IPv4', cfConnectingIp: '  203.0.113.42  ', expectedIp: '203.0.113.42' },
      { label: 'IPv6', cfConnectingIp: '2001:db8::42', expectedIp: '2001:db8::42' },
    ])
    .run(async ({ assert }, { cfConnectingIp, expectedIp }) => {
      cloudflareConfig.trustHeaders = true

      const res = await originalFetch(`${baseUrl}/ingest/e/`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': '172.68.10.5',
          'cf-connecting-ip': cfConnectingIp,
        },
        body: '{}',
      })

      assert.equal(res.status, 200)
      assert.lengthOf(capturedHeaders, 1)
      assert.equal(capturedHeaders[0].get('x-forwarded-for'), expectedIp)
      assert.equal(capturedHeaders[0].get('x-real-ip'), expectedIp)
    })

  test('ignores CF-Connecting-IP when Cloudflare headers are not trusted', async ({ assert }) => {
    cloudflareConfig.trustHeaders = false

    const res = await originalFetch(`${baseUrl}/ingest/e/`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': '172.68.10.5',
        'cf-connecting-ip': '203.0.113.42',
      },
      body: '{}',
    })

    assert.equal(res.status, 200)
    assert.lengthOf(capturedHeaders, 1)
    assert.equal(capturedHeaders[0].get('x-forwarded-for'), '172.68.10.5')
    assert.equal(capturedHeaders[0].get('x-real-ip'), '172.68.10.5')
  })

  test('falls back to the proxy IP when CF-Connecting-IP is {label}')
    .with([
      { label: 'missing', cfConnectingIp: undefined },
      { label: 'blank', cfConnectingIp: '   ' },
      { label: 'not an IP', cfConnectingIp: 'not-an-ip' },
      { label: 'a list of IPs', cfConnectingIp: '203.0.113.1, 198.51.100.2' },
    ])
    .run(async ({ assert }, { cfConnectingIp }) => {
      cloudflareConfig.trustHeaders = true

      const headers: Record<string, string> = {
        'content-type': 'application/json',
        'x-forwarded-for': '172.68.10.5',
      }
      if (cfConnectingIp !== undefined) {
        headers['cf-connecting-ip'] = cfConnectingIp
      }

      const res = await originalFetch(`${baseUrl}/ingest/e/`, {
        method: 'POST',
        headers,
        body: '{}',
      })

      assert.equal(res.status, 200)
      assert.lengthOf(capturedHeaders, 1)
      assert.equal(capturedHeaders[0].get('x-forwarded-for'), '172.68.10.5')
      assert.equal(capturedHeaders[0].get('x-real-ip'), '172.68.10.5')
    })
})

test.group('Cloudflare visitor IP in rate limiting', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => () => limiter.clear(['memory']))
  group.each.setup(() => {
    const originalTrust = cloudflareConfig.trustHeaders

    return () => {
      cloudflareConfig.trustHeaders = originalTrust
    }
  })

  test('isolates rate-limit buckets by CF-Connecting-IP when Cloudflare headers are trusted', async ({
    assert,
  }) => {
    cloudflareConfig.trustHeaders = true
    const { publication } = await setupPublishedZine()
    const readerUrl = `${baseUrl}${urlFor('published_zines.show', { publicId: publication.publicId })}`

    const firstVisitorHit1 = await fetch(readerUrl, {
      headers: {
        'Accept': 'text/html',
        'X-Forwarded-For': '172.68.10.5',
        'CF-Connecting-IP': '203.0.113.10',
      },
    })
    const firstVisitorHit2 = await fetch(readerUrl, {
      headers: {
        'Accept': 'text/html',
        'X-Forwarded-For': '172.68.10.5',
        'CF-Connecting-IP': '203.0.113.10',
      },
    })
    const secondVisitorHit1 = await fetch(readerUrl, {
      headers: {
        'Accept': 'text/html',
        'X-Forwarded-For': '172.68.10.5',
        'CF-Connecting-IP': '203.0.113.20',
      },
    })

    assert.equal(firstVisitorHit1.status, 200)
    assert.equal(firstVisitorHit2.status, 200)
    assert.equal(secondVisitorHit1.status, 200)
    assert.equal(firstVisitorHit1.headers.get('x-ratelimit-remaining'), '119')
    assert.equal(firstVisitorHit2.headers.get('x-ratelimit-remaining'), '118')
    assert.equal(secondVisitorHit1.headers.get('x-ratelimit-remaining'), '119')
  })

  test('shares the proxy IP rate-limit bucket when Cloudflare headers are not trusted', async ({
    assert,
  }) => {
    cloudflareConfig.trustHeaders = false
    const { publication } = await setupPublishedZine()
    const readerUrl = `${baseUrl}${urlFor('published_zines.show', { publicId: publication.publicId })}`

    const hit1 = await fetch(readerUrl, {
      headers: {
        'Accept': 'text/html',
        'X-Forwarded-For': '172.68.10.5',
        'CF-Connecting-IP': '203.0.113.10',
      },
    })
    const hit2 = await fetch(readerUrl, {
      headers: {
        'Accept': 'text/html',
        'X-Forwarded-For': '172.68.10.5',
        'CF-Connecting-IP': '203.0.113.20',
      },
    })

    assert.equal(hit1.status, 200)
    assert.equal(hit2.status, 200)
    assert.equal(hit1.headers.get('x-ratelimit-remaining'), '119')
    assert.equal(hit2.headers.get('x-ratelimit-remaining'), '118')
  })

  test('falls back to the proxy IP rate-limit bucket when CF-Connecting-IP is missing or invalid', async ({
    assert,
  }) => {
    cloudflareConfig.trustHeaders = true
    const { publication } = await setupPublishedZine()
    const readerUrl = `${baseUrl}${urlFor('published_zines.show', { publicId: publication.publicId })}`

    const invalidHeaderHit = await fetch(readerUrl, {
      headers: {
        'Accept': 'text/html',
        'X-Forwarded-For': '172.68.10.5',
        'CF-Connecting-IP': 'not-an-ip',
      },
    })
    const missingHeaderHit = await fetch(readerUrl, {
      headers: {
        'Accept': 'text/html',
        'X-Forwarded-For': '172.68.10.5',
      },
    })

    assert.equal(invalidHeaderHit.status, 200)
    assert.equal(missingHeaderHit.status, 200)
    assert.equal(invalidHeaderHit.headers.get('x-ratelimit-remaining'), '119')
    assert.equal(missingHeaderHit.headers.get('x-ratelimit-remaining'), '118')
  })
})
