import { once } from 'node:events'
import { IncomingMessage } from 'node:http'
import { Socket, createConnection } from 'node:net'
import { type Attributes, context, type Span, trace, TraceFlags } from '@opentelemetry/api'
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks'
import { test } from '@japa/runner'
import { Exception } from '@adonisjs/core/exceptions'
import testUtils from '@adonisjs/core/services/test_utils'
import env from '#start/env'
import PosthogContextMiddleware from '#middleware/posthog_context_middleware'
import HttpExceptionHandler from '#exceptions/handler'
import { UserFactory } from '#database/factories/user_factory'
import { useFakePostHog } from '#tests/helpers/fake_posthog'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

test.group('PostHog server context and error reporting', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('prefers the authenticated user ID over client tracing headers', async ({ assert }) => {
    const fakePostHog = useFakePostHog()
    const user = await UserFactory.create()
    const ctx = await testUtils.createHttpContext()

    ctx.request.request.headers['x-posthog-distinct-id'] = 'spoofed-client-id'
    ctx.request.request.headers['x-posthog-session-id'] = 'session-123'
    Object.defineProperty(ctx, 'auth', {
      value: { user },
      configurable: true,
    })

    const middleware = new PosthogContextMiddleware()
    let observedContext: typeof fakePostHog.currentContext

    await middleware.handle(ctx, async () => {
      observedContext = fakePostHog.currentContext
    })

    assert.deepEqual(observedContext, {
      distinctId: String(user.id),
      sessionId: 'session-123',
    })
  })

  test('falls back to a generated UUID when x-posthog-distinct-id is blank', async ({ assert }) => {
    const fakePostHog = useFakePostHog()
    const ctx = await testUtils.createHttpContext()

    ctx.request.request.headers['x-posthog-distinct-id'] = '   '
    Object.defineProperty(ctx, 'auth', {
      value: { user: undefined },
      configurable: true,
    })

    const middleware = new PosthogContextMiddleware()
    let observedContext: typeof fakePostHog.currentContext

    await middleware.handle(ctx, async () => {
      observedContext = fakePostHog.currentContext
    })

    assert.exists(observedContext)
    assert.match(observedContext!.distinctId!, UUID_PATTERN)
    assert.deepEqual(observedContext!.options, { process_person_profile: false })
  })

  test('preserves anonymous tracing headers with personless options', async ({ assert }) => {
    const fakePostHog = useFakePostHog()
    const ctx = await testUtils.createHttpContext()

    ctx.request.request.headers['x-posthog-distinct-id'] = 'anon-browser-id'
    ctx.request.request.headers['x-posthog-session-id'] = 'anon-session-id'
    Object.defineProperty(ctx, 'auth', {
      value: { user: undefined },
      configurable: true,
    })

    const middleware = new PosthogContextMiddleware()
    let observedContext: typeof fakePostHog.currentContext

    await middleware.handle(ctx, async () => {
      observedContext = fakePostHog.currentContext
    })

    assert.deepEqual(observedContext, {
      distinctId: 'anon-browser-id',
      sessionId: 'anon-session-id',
      options: { process_person_profile: false },
    })
  })

  test('reports 500 errors to PostHog with signed-in identity and skips ignored 404 errors', async ({
    assert,
  }) => {
    const fakePostHog = useFakePostHog()
    const user = await UserFactory.create()
    const req = new IncomingMessage(new Socket())
    req.url = '/editor?tab=pages'
    req.method = 'GET'
    const ctx = await testUtils.createHttpContext({ req })
    ctx.request.request.headers['x-posthog-distinct-id'] = 'spoofed-client-id'
    ctx.request.request.headers['x-posthog-session-id'] = 'signed-in-session-123'
    Object.defineProperty(ctx, 'auth', {
      value: { user },
      configurable: true,
    })

    const handler = new HttpExceptionHandler()
    const notFound = new Exception('Missing page', { status: 404 })
    await handler.report(notFound, ctx)
    assert.lengthOf(fakePostHog.exceptions, 0)

    const failure = new Error('Unexpected server failure')
    await handler.report(failure, ctx)
    assert.lengthOf(fakePostHog.exceptions, 1)
    assert.equal(fakePostHog.exceptions[0].error, failure)
    assert.equal(fakePostHog.exceptions[0].distinctId, String(user.id))
    assert.equal(fakePostHog.exceptions[0].properties?.$session_id, 'signed-in-session-123')
    assert.isUndefined(fakePostHog.exceptions[0].options)
    assert.equal(fakePostHog.exceptions[0].properties?.status_code, 500)
    assert.equal(fakePostHog.exceptions[0].properties?.http_method, 'GET')
    assert.equal(fakePostHog.exceptions[0].properties?.route_path, '/editor')
  })

  test('preserves anonymous headers and personless options when reporting errors', async ({
    assert,
  }) => {
    const fakePostHog = useFakePostHog()
    const ctx = await testUtils.createHttpContext()

    ctx.request.request.headers['x-posthog-distinct-id'] = 'anon-browser-id'
    ctx.request.request.headers['x-posthog-session-id'] = 'anon-session-id'
    Object.defineProperty(ctx, 'auth', {
      value: { user: undefined },
      configurable: true,
    })

    const handler = new HttpExceptionHandler()
    const failure = new Error('Anonymous failure')
    await handler.report(failure, ctx)

    assert.lengthOf(fakePostHog.exceptions, 1)
    assert.equal(fakePostHog.exceptions[0].distinctId, 'anon-browser-id')
    assert.equal(fakePostHog.exceptions[0].properties?.$session_id, 'anon-session-id')
    assert.deepEqual(fakePostHog.exceptions[0].options, { process_person_profile: false })
  })

  test('attaches active OpenTelemetry trace and span IDs to reported exceptions', async ({
    assert,
    cleanup,
  }) => {
    const fakePostHog = useFakePostHog()
    const contextManager = new AsyncLocalStorageContextManager().enable()
    context.setGlobalContextManager(contextManager)
    cleanup(() => {
      contextManager.disable()
      context.disable()
    })

    const ctx = await testUtils.createHttpContext()
    Object.defineProperty(ctx, 'auth', {
      value: { user: undefined },
      configurable: true,
    })

    const traceId = '0123456789abcdef0123456789abcdef'
    const spanId = '0123456789abcdef'
    const spanContext = trace.setSpanContext(context.active(), {
      traceId,
      spanId,
      traceFlags: TraceFlags.SAMPLED,
    })

    const handler = new HttpExceptionHandler()
    const failure = new Error('Traced failure')
    await context.with(spanContext, () => handler.report(failure, ctx))

    assert.lengthOf(fakePostHog.exceptions, 1)
    assert.equal(fakePostHog.exceptions[0].properties?.$trace_id, traceId)
    assert.equal(fakePostHog.exceptions[0].properties?.$span_id, spanId)
  })

  test('attaches posthogDistinctId and sessionId to the active OpenTelemetry span', async ({
    assert,
    cleanup,
  }) => {
    useFakePostHog()
    const contextManager = new AsyncLocalStorageContextManager().enable()
    context.setGlobalContextManager(contextManager)
    cleanup(() => {
      contextManager.disable()
      context.disable()
    })

    const recordedAttributes: Attributes = {}
    const fakeSpan = {
      setAttributes(attrs: Attributes) {
        Object.assign(recordedAttributes, attrs)
        return this
      },
      setAttribute(key: string, value: Attributes[string]) {
        recordedAttributes[key] = value
        return this
      },
    } as unknown as Span

    const user = await UserFactory.create()
    const ctx = await testUtils.createHttpContext()
    ctx.request.request.headers['x-posthog-session-id'] = 'otel-session-456'
    Object.defineProperty(ctx, 'auth', {
      value: { user },
      configurable: true,
    })

    const middleware = new PosthogContextMiddleware()
    const spanContext = trace.setSpan(context.active(), fakeSpan)
    await context.with(spanContext, () => middleware.handle(ctx, async () => {}))

    assert.deepEqual(recordedAttributes, {
      posthogDistinctId: String(user.id),
      sessionId: 'otel-session-456',
    })
  })

  test('renders fallback HTML for 404 when ctx.inertia is undefined and status pages are enabled', async ({
    assert,
  }) => {
    class ProductionHttpExceptionHandler extends HttpExceptionHandler {
      protected debug = false
      protected renderStatusPages = true
    }

    const req = new IncomingMessage(new Socket())
    req.url = '/missing'
    req.method = 'GET'
    req.headers.accept = 'text/html'
    const ctx = await testUtils.createHttpContext({ req })

    const handler = new ProductionHttpExceptionHandler()
    await handler.handle(new Exception('Missing page', { status: 404 }), ctx)

    assert.equal(ctx.response.getStatus(), 404)
    assert.equal(ctx.response.getHeader('x-robots-tag'), 'noindex, nofollow')
    assert.equal(ctx.response.getBody(), '<p>Not Found</p>')
  })

  test(
    'renders fallback HTML for {status} errors when ctx.inertia is undefined and status pages are enabled'
  )
    .with([
      { status: 500, expectedBody: '<p>Internal Server Error</p>' },
      { status: 503, expectedBody: '<p>Service Unavailable</p>' },
    ])
    .run(async ({ assert }, { status, expectedBody }) => {
      class ProductionHttpExceptionHandler extends HttpExceptionHandler {
        protected debug = false
        protected renderStatusPages = true
      }

      const req = new IncomingMessage(new Socket())
      req.url = '/ingest/e/'
      req.method = 'POST'
      req.headers.accept = '*/*'
      const ctx = await testUtils.createHttpContext({ req })

      const handler = new ProductionHttpExceptionHandler()
      await handler.handle(new Exception('Server error', { status }), ctx)

      assert.equal(ctx.response.getStatus(), status)
      assert.equal(ctx.response.getHeader('x-robots-tag'), 'noindex, nofollow')
      assert.equal(ctx.response.getBody(), expectedBody)
    })

  test('skips reporting and handles client-aborted errors without crashing', async ({ assert }) => {
    const fakePostHog = useFakePostHog()
    const req = new IncomingMessage(new Socket())
    req.url = '/ingest/e/'
    req.method = 'POST'
    const ctx = await testUtils.createHttpContext({ req })

    const handler = new HttpExceptionHandler()
    const aborted = Object.assign(new Error('aborted'), { code: 'ECONNRESET' })

    await handler.report(aborted, ctx)
    await handler.handle(aborted, ctx)

    assert.lengthOf(fakePostHog.exceptions, 0)
    assert.equal(ctx.response.getStatus(), 499)
  })

  test('skips reporting stream premature close errors when the client socket is destroyed', async ({
    assert,
  }) => {
    const fakePostHog = useFakePostHog()
    const req = new IncomingMessage(new Socket())
    req.url = '/ingest/e/'
    req.method = 'POST'
    const ctx = await testUtils.createHttpContext({ req })
    ctx.request.request.destroy()

    const handler = new HttpExceptionHandler()
    const prematureClose = Object.assign(new Error('Premature close'), {
      code: 'ERR_STREAM_PREMATURE_CLOSE',
    })

    await handler.report(prematureClose, ctx)
    await handler.handle(prematureClose, ctx)

    assert.lengthOf(fakePostHog.exceptions, 0)
    assert.equal(ctx.response.getStatus(), 499)
  })

  test('still reports non-aborted ECONNRESET errors when the client connection is healthy', async ({
    assert,
  }) => {
    const fakePostHog = useFakePostHog()
    const req = new IncomingMessage(new Socket())
    req.url = '/zines'
    req.method = 'POST'
    const ctx = await testUtils.createHttpContext({ req })

    const handler = new HttpExceptionHandler()
    const upstreamReset = Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' })

    await handler.report(upstreamReset, ctx)

    assert.lengthOf(fakePostHog.exceptions, 1)
    assert.equal(fakePostHog.exceptions[0].error, upstreamReset)
  })

  test('ignores client-aborted POST requests through the HTTP server without reporting to PostHog', async ({
    assert,
  }) => {
    const fakePostHog = useFakePostHog()
    const host = env.get('HOST')
    const port = env.get('PORT')

    const socket = createConnection({ host, port })
    await once(socket, 'connect')

    socket.resume()
    socket.end(
      'POST /webhooks/polar HTTP/1.1\r\n' +
        `Host: ${host}:${port}\r\n` +
        'Content-Type: application/json\r\n' +
        'Content-Length: 200\r\n' +
        '\r\n' +
        '{"partial":true'
    )
    await once(socket, 'close')

    const followUp = await fetch(`http://${host}:${port}/health`)

    assert.equal(followUp.status, 200)
    assert.lengthOf(fakePostHog.exceptions, 0)
  })

  // flow-allow flow-design-tests: Do not call a handler directly; no app route deterministically throws a DOMException AbortError on a destroyed client socket
  test('skips reporting AbortError when the client socket is destroyed', async ({ assert }) => {
    const fakePostHog = useFakePostHog()
    const req = new IncomingMessage(new Socket())
    req.url = '/ingest/e/'
    req.method = 'POST'
    const ctx = await testUtils.createHttpContext({ req })
    ctx.request.request.destroy()

    const handler = new HttpExceptionHandler()
    const aborted = new DOMException('The operation was aborted', 'AbortError')

    await handler.report(aborted, ctx)

    assert.lengthOf(fakePostHog.exceptions, 0)
  })

  // flow-allow flow-design-tests: Do not call a handler directly; no app route deterministically throws a DOMException AbortError on a destroyed client socket
  test('responds with 499 for AbortError when the client socket is destroyed', async ({
    assert,
  }) => {
    const req = new IncomingMessage(new Socket())
    req.url = '/ingest/e/'
    req.method = 'POST'
    const ctx = await testUtils.createHttpContext({ req })
    ctx.request.request.destroy()

    const handler = new HttpExceptionHandler()
    const aborted = new DOMException('The operation was aborted', 'AbortError')

    await handler.handle(aborted, ctx)

    assert.equal(ctx.response.getStatus(), 499)
  })

  // flow-allow flow-design-tests: Do not call a handler directly; no app route deterministically throws an unhandled upstream AbortError on a healthy client connection
  test('still reports AbortError when the client connection is healthy', async ({ assert }) => {
    const fakePostHog = useFakePostHog()
    const req = new IncomingMessage(new Socket())
    req.url = '/zines'
    req.method = 'POST'
    const ctx = await testUtils.createHttpContext({ req })

    const handler = new HttpExceptionHandler()
    const upstreamAbort = new DOMException('Upstream request timed out', 'AbortError')

    await handler.report(upstreamAbort, ctx)

    assert.lengthOf(fakePostHog.exceptions, 1)
    assert.equal(fakePostHog.exceptions[0].error, upstreamAbort)
  })

  // flow-allow flow-design-tests: Do not call a handler directly; no app route deterministically throws an unrelated server error after the client socket is destroyed
  test('still reports unrelated server errors even when the client socket is destroyed', async ({
    assert,
  }) => {
    const fakePostHog = useFakePostHog()
    const req = new IncomingMessage(new Socket())
    req.url = '/zines'
    req.method = 'POST'
    const ctx = await testUtils.createHttpContext({ req })
    ctx.request.request.destroy()

    const handler = new HttpExceptionHandler()
    const serverFailure = new Error('Unexpected server failure')

    await handler.report(serverFailure, ctx)

    assert.lengthOf(fakePostHog.exceptions, 1)
    assert.equal(fakePostHog.exceptions[0].error, serverFailure)
  })
})
