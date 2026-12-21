import { once } from 'node:events'
import { IncomingMessage } from 'node:http'
import { Socket } from 'node:net'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import ClientConnection from '../../app/http/client_connection.js'

test.group('ClientConnection', () => {
  test('reports a healthy connection as not disconnected', async ({ assert }) => {
    const req = new IncomingMessage(new Socket())
    const ctx = await testUtils.createHttpContext({ req })

    assert.isFalse(new ClientConnection(ctx).isDisconnected())
  })

  test('reports a connection as disconnected when the incoming request is destroyed before completion', async ({
    assert,
  }) => {
    const req = new IncomingMessage(new Socket())
    const ctx = await testUtils.createHttpContext({ req })
    ctx.request.request.destroy()

    assert.isTrue(new ClientConnection(ctx).isDisconnected())
  })

  test('reports a connection as disconnected when readableAborted is true', async ({ assert }) => {
    const req = new IncomingMessage(new Socket())
    const ctx = await testUtils.createHttpContext({ req })
    Object.defineProperty(ctx.request.request, 'readableAborted', { value: true })

    assert.isTrue(new ClientConnection(ctx).isDisconnected())
  })

  test('reports a connection as disconnected when the response stream is destroyed', async ({
    assert,
  }) => {
    const req = new IncomingMessage(new Socket())
    const ctx = await testUtils.createHttpContext({ req })
    ctx.response.response.destroy()

    assert.isTrue(new ClientConnection(ctx).isDisconnected())
  })

  test('does not report a completed request as disconnected when destroyed after ending', async ({
    assert,
  }) => {
    const req = new IncomingMessage(new Socket())
    const ctx = await testUtils.createHttpContext({ req })
    ctx.request.request.complete = true
    ctx.request.request.push(null)
    ctx.request.request.resume()
    await once(ctx.request.request, 'end')
    ctx.request.request.destroy()

    assert.isFalse(new ClientConnection(ctx).isDisconnected())
  })

  test('recognizes Node ECONNRESET aborted error even before stream disconnect flags are set', async ({
    assert,
  }) => {
    const req = new IncomingMessage(new Socket())
    const ctx = await testUtils.createHttpContext({ req })
    const aborted = Object.assign(new Error('aborted'), { code: 'ECONNRESET' })

    assert.isTrue(new ClientConnection(ctx).isAbortError(aborted))
  })

  test('recognizes {label} as an abort error when the client is disconnected')
    .with([
      {
        label: 'ECONNRESET',
        buildError: () => Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' }),
      },
      {
        label: 'ECONNABORTED',
        buildError: () => Object.assign(new Error('connection aborted'), { code: 'ECONNABORTED' }),
      },
      {
        label: 'ERR_STREAM_PREMATURE_CLOSE',
        buildError: () =>
          Object.assign(new Error('Premature close'), { code: 'ERR_STREAM_PREMATURE_CLOSE' }),
      },
      {
        label: 'EPIPE',
        buildError: () => Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }),
      },
      {
        label: 'aborted message without code',
        buildError: () => new Error('aborted'),
      },
      {
        label: 'Error with AbortError name',
        buildError: () => Object.assign(new Error('request cancelled'), { name: 'AbortError' }),
      },
      {
        label: 'DOMException AbortError',
        buildError: () => new DOMException('The operation was aborted', 'AbortError'),
      },
    ])
    .run(async ({ assert }, { buildError }) => {
      const req = new IncomingMessage(new Socket())
      const ctx = await testUtils.createHttpContext({ req })
      ctx.request.request.destroy()

      assert.isTrue(new ClientConnection(ctx).isAbortError(buildError()))
    })

  test('does not treat {label} as a client abort when the client connection is healthy')
    .with([
      {
        label: 'upstream ECONNRESET',
        buildError: () => Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' }),
      },
      {
        label: 'upstream ECONNABORTED',
        buildError: () => Object.assign(new Error('connection aborted'), { code: 'ECONNABORTED' }),
      },
      {
        label: 'upstream ERR_STREAM_PREMATURE_CLOSE',
        buildError: () =>
          Object.assign(new Error('Premature close'), { code: 'ERR_STREAM_PREMATURE_CLOSE' }),
      },
      {
        label: 'upstream EPIPE',
        buildError: () => Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }),
      },
      {
        label: 'plain aborted error without ECONNRESET',
        buildError: () => new Error('aborted'),
      },
      {
        label: 'upstream DOMException AbortError',
        buildError: () => new DOMException('The operation was aborted', 'AbortError'),
      },
    ])
    .run(async ({ assert }, { buildError }) => {
      const req = new IncomingMessage(new Socket())
      const ctx = await testUtils.createHttpContext({ req })

      assert.isFalse(new ClientConnection(ctx).isAbortError(buildError()))
    })

  test('does not suppress unrelated server errors even when the client is disconnected', async ({
    assert,
  }) => {
    const req = new IncomingMessage(new Socket())
    const ctx = await testUtils.createHttpContext({ req })
    ctx.request.request.destroy()

    assert.isFalse(new ClientConnection(ctx).isAbortError(new Error('Unexpected server failure')))
  })

  test('returns false for non-object thrown values ({label})')
    .with([
      { label: 'null', value: null },
      { label: 'undefined', value: undefined },
      { label: 'string', value: 'aborted' },
      { label: 'number', value: 499 },
    ])
    .run(async ({ assert }, { value }) => {
      const req = new IncomingMessage(new Socket())
      const ctx = await testUtils.createHttpContext({ req })
      ctx.request.request.destroy()

      assert.isFalse(new ClientConnection(ctx).isAbortError(value))
    })
})
