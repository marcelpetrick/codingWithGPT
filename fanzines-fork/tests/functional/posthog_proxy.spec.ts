import { once } from 'node:events'
import { createConnection } from 'node:net'
import { test } from '@japa/runner'
import env from '#start/env'
import posthogConfig from '#config/posthog'
import { useFakePostHog } from '#tests/helpers/fake_posthog'
import { extractInertiaPageFromHtml } from '#tests/helpers/entitlement_fixtures'

test.group('PostHog reverse proxy middleware', (group) => {
  const baseUrl = `http://${env.get('HOST')}:${env.get('PORT')}`
  const originalFetch = globalThis.fetch

  group.each.setup(() => {
    const originalToken = posthogConfig.projectToken
    const originalHost = posthogConfig.host
    const originalAssetsHost = posthogConfig.assetsHost
    const originalUiHost = posthogConfig.uiHost

    return () => {
      posthogConfig.projectToken = originalToken
      posthogConfig.host = originalHost
      posthogConfig.assetsHost = originalAssetsHost
      posthogConfig.uiHost = originalUiHost
      globalThis.fetch = originalFetch
    }
  })

  test('returns 404 when PostHog is disabled', async ({ assert }) => {
    posthogConfig.projectToken = ''
    posthogConfig.host = ''

    const res = await originalFetch(`${baseUrl}/ingest/flags/?v=2`)

    assert.equal(res.status, 404)
  })

  test('routes /ingest/static/* and /ingest/array/* to the assets host with matching Host header')
    .with([
      {
        path: '/ingest/static/array.js',
        expectedUrl: 'https://us-assets.i.posthog.com/static/array.js',
      },
      {
        path: '/ingest/array/phc_test/config.js',
        expectedUrl: 'https://us-assets.i.posthog.com/array/phc_test/config.js',
      },
    ])
    .run(async ({ assert }, { path, expectedUrl }) => {
      posthogConfig.projectToken = 'phc_test'
      posthogConfig.host = 'https://us.i.posthog.com'
      posthogConfig.assetsHost = 'https://us-assets.i.posthog.com'

      const captured: Array<{ url: string; headers: Headers }> = []
      globalThis.fetch = async (input, init) => {
        captured.push({
          url: String(input),
          headers: new Headers(init?.headers),
        })
        return new Response('console.log("ok")', {
          status: 200,
          headers: { 'content-type': 'application/javascript' },
        })
      }

      const res = await originalFetch(`${baseUrl}${path}`)

      assert.equal(res.status, 200)
      assert.equal(await res.text(), 'console.log("ok")')
      assert.lengthOf(captured, 1)
      assert.equal(captured[0].url, expectedUrl)
      assert.equal(captured[0].headers.get('host'), 'us-assets.i.posthog.com')
    })

  test('routes /ingest/flags/?v=2 to the ingest host preserving query string', async ({
    assert,
  }) => {
    posthogConfig.projectToken = 'phc_test'
    posthogConfig.host = 'https://us.i.posthog.com'
    posthogConfig.assetsHost = 'https://us-assets.i.posthog.com'

    let capturedUrl = ''
    let capturedHost = ''
    globalThis.fetch = async (input, init) => {
      capturedUrl = String(input)
      capturedHost = new Headers(init?.headers).get('host') ?? ''
      return new Response(JSON.stringify({ featureFlags: {} }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }

    const res = await originalFetch(`${baseUrl}/ingest/flags/?v=2`)

    assert.equal(res.status, 200)
    assert.equal(capturedUrl, 'https://us.i.posthog.com/flags/?v=2')
    assert.equal(capturedHost, 'us.i.posthog.com')
  })

  test('forwards POST /ingest/e/ raw body, Content-Encoding, and PostHog-* headers intact', async ({
    assert,
  }) => {
    posthogConfig.projectToken = 'phc_test'
    posthogConfig.host = 'https://us.i.posthog.com'
    posthogConfig.assetsHost = 'https://us-assets.i.posthog.com'

    const rawCompressedPayload = Buffer.from([0x1f, 0x8b, 0x08, 0x00, 0xaa, 0xbb, 0xcc, 0xdd])
    let capturedUrl = ''
    let capturedMethod = ''
    let capturedHeaders: Headers | null = null
    let capturedBody: Buffer | null = null

    globalThis.fetch = async (input, init) => {
      capturedUrl = String(input)
      capturedMethod = init?.method ?? ''
      capturedHeaders = new Headers(init?.headers)
      capturedBody = init?.body ? Buffer.from(init.body as Uint8Array) : null
      return new Response(JSON.stringify({ status: 1 }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }

    const res = await originalFetch(`${baseUrl}/ingest/e/`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'content-encoding': 'gzip',
        'posthog-test-header': 'trace-123',
      },
      body: rawCompressedPayload,
    })

    assert.equal(res.status, 200)
    assert.equal(capturedUrl, 'https://us.i.posthog.com/e/')
    assert.equal(capturedMethod, 'POST')
    assert.equal(capturedHeaders!.get('host'), 'us.i.posthog.com')
    assert.equal(capturedHeaders!.get('content-encoding'), 'gzip')
    assert.equal(capturedHeaders!.get('posthog-test-header'), 'trace-123')
    assert.isTrue(capturedBody!.equals(rawCompressedPayload))
  })

  test('forwards PostHog Bearer authorization and strips cookies and non-PostHog authorization', async ({
    assert,
  }) => {
    posthogConfig.projectToken = 'phc_test'
    posthogConfig.host = 'https://us.i.posthog.com'
    posthogConfig.assetsHost = 'https://us-assets.i.posthog.com'

    const capturedHeaders: Headers[] = []
    globalThis.fetch = async (_input, init) => {
      capturedHeaders.push(new Headers(init?.headers))
      return new Response('ok', { status: 200 })
    }

    await originalFetch(`${baseUrl}/ingest/e/`, {
      method: 'POST',
      headers: {
        authorization: 'Bearer phc_allowed_token',
        cookie: 'adonis-session=super-secret',
      },
      body: '{}',
    })

    await originalFetch(`${baseUrl}/ingest/e/`, {
      method: 'POST',
      headers: {
        authorization: 'Bearer secret-session',
        cookie: 'adonis-session=super-secret',
      },
      body: '{}',
    })

    assert.lengthOf(capturedHeaders, 2)
    assert.equal(capturedHeaders[0].get('authorization'), 'Bearer phc_allowed_token')
    assert.isNull(capturedHeaders[0].get('cookie'))
    assert.isNull(capturedHeaders[1].get('authorization'))
    assert.isNull(capturedHeaders[1].get('cookie'))
  })

  test('preserves upstream status and Retry-After while stripping Content-Encoding and upstream Content-Length', async ({
    assert,
  }) => {
    posthogConfig.projectToken = 'phc_test'
    posthogConfig.host = 'https://us.i.posthog.com'
    posthogConfig.assetsHost = 'https://us-assets.i.posthog.com'

    globalThis.fetch = async () => {
      return new Response('rate limited', {
        status: 429,
        headers: {
          'content-type': 'text/plain; charset=utf-8',
          'retry-after': '45',
          'content-encoding': 'gzip',
          'content-length': '9999',
          'set-cookie': 'ph_cookie=should-not-forward',
          'access-control-allow-origin': '*',
        },
      })
    }

    const res = await originalFetch(`${baseUrl}/ingest/flags/?v=2`)

    assert.equal(res.status, 429)
    assert.equal(res.headers.get('retry-after'), '45')
    assert.isNull(res.headers.get('content-encoding'))
    assert.isNull(res.headers.get('set-cookie'))
    assert.isNull(res.headers.get('access-control-allow-origin'))
    assert.equal(res.headers.get('content-length'), String(Buffer.byteLength('rate limited')))
    assert.equal(await res.text(), 'rate limited')
  })

  test('answers OPTIONS /ingest/* with 204 and Allow header without calling upstream', async ({
    assert,
  }) => {
    posthogConfig.projectToken = 'phc_test'
    posthogConfig.host = 'https://us.i.posthog.com'
    posthogConfig.assetsHost = 'https://us-assets.i.posthog.com'

    let upstreamCalled = false
    globalThis.fetch = async () => {
      upstreamCalled = true
      return new Response('ok', { status: 200 })
    }

    const res = await originalFetch(`${baseUrl}/ingest/e/`, {
      method: 'OPTIONS',
    })

    assert.equal(res.status, 204)
    assert.equal(res.headers.get('allow'), 'GET, POST, HEAD, OPTIONS')
    assert.isFalse(upstreamCalled)
  })

  test('returns 413 without calling upstream when payload exceeds the proxy body limit', async ({
    assert,
  }) => {
    posthogConfig.projectToken = 'phc_test'
    posthogConfig.host = 'https://us.i.posthog.com'
    posthogConfig.assetsHost = 'https://us-assets.i.posthog.com'

    let upstreamCalled = false
    globalThis.fetch = async () => {
      upstreamCalled = true
      return new Response('ok', { status: 200 })
    }

    const oversizedPayload = Buffer.alloc(2 * 1024 * 1024 + 1, 0x61)
    const res = await originalFetch(`${baseUrl}/ingest/e/`, {
      method: 'POST',
      headers: { 'content-type': 'application/octet-stream' },
      body: oversizedPayload,
    })

    assert.equal(res.status, 413)
    assert.isFalse(upstreamCalled)
  })

  test('returns 405 on unsupported HTTP methods', async ({ assert }) => {
    posthogConfig.projectToken = 'phc_test'
    posthogConfig.host = 'https://us.i.posthog.com'
    posthogConfig.assetsHost = 'https://us-assets.i.posthog.com'

    const res = await originalFetch(`${baseUrl}/ingest/e/`, {
      method: 'DELETE',
    })

    assert.equal(res.status, 405)
    assert.equal(res.headers.get('allow'), 'GET, POST, HEAD, OPTIONS')
  })

  test('returns 502 when upstream fetch throws', async ({ assert }) => {
    posthogConfig.projectToken = 'phc_test'
    posthogConfig.host = 'https://us.i.posthog.com'
    posthogConfig.assetsHost = 'https://us-assets.i.posthog.com'

    let observedSignal: AbortSignal | null | undefined
    globalThis.fetch = async (_input, init) => {
      observedSignal = init?.signal
      throw new Error('Upstream connection refused')
    }

    const res = await originalFetch(`${baseUrl}/ingest/e/`, {
      method: 'POST',
      body: '{}',
    })

    assert.equal(res.status, 502)
    assert.exists(observedSignal)
  })

  test('ignores client-aborted POST requests without calling upstream or reporting exceptions', async ({
    assert,
  }) => {
    const fakePostHog = useFakePostHog()
    posthogConfig.projectToken = 'phc_test'
    posthogConfig.host = 'https://us.i.posthog.com'
    posthogConfig.assetsHost = 'https://us-assets.i.posthog.com'

    let upstreamCalls = 0
    globalThis.fetch = async () => {
      upstreamCalls += 1
      return new Response('ok', { status: 200 })
    }

    const socket = createConnection({
      host: env.get('HOST'),
      port: env.get('PORT'),
    })
    await once(socket, 'connect')

    socket.resume()
    socket.end(
      'POST /ingest/e/ HTTP/1.1\r\n' +
        `Host: ${env.get('HOST')}:${env.get('PORT')}\r\n` +
        'Content-Type: application/json\r\n' +
        'Content-Length: 200\r\n' +
        '\r\n' +
        '{"partial":true'
    )
    await once(socket, 'close')

    const followUp = await originalFetch(`${baseUrl}/ingest/flags/?v=2`)

    assert.equal(followUp.status, 200)
    assert.equal(upstreamCalls, 1)
    assert.lengthOf(fakePostHog.exceptions, 0)
  })

  test('shares /ingest proxy path and uiHost in Inertia page props when PostHog is configured', async ({
    assert,
  }) => {
    posthogConfig.projectToken = 'phc_test'
    posthogConfig.host = 'https://us.i.posthog.com'
    posthogConfig.assetsHost = 'https://us-assets.i.posthog.com'
    posthogConfig.uiHost = 'https://us.posthog.com'

    const res = await originalFetch(`${baseUrl}/`)
    assert.equal(res.status, 200)

    const page = extractInertiaPageFromHtml<{
      posthog?: { projectToken: string; host: string; uiHost: string; captureTestEvents: boolean }
    }>(await res.text())

    assert.deepEqual(page.props.posthog, {
      projectToken: 'phc_test',
      host: '/ingest',
      uiHost: 'https://us.posthog.com',
      captureTestEvents: true,
    })
  })
})
