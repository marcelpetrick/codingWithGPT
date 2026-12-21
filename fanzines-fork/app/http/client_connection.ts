import type { HttpContext } from '@adonisjs/core/http'

const CLIENT_ABORT_ERROR_CODES = new Set([
  'ECONNRESET',
  'ECONNABORTED',
  'ERR_STREAM_PREMATURE_CLOSE',
  'EPIPE',
])

export default class ClientConnection {
  constructor(private readonly ctx: HttpContext) {}

  expectsJson(): boolean {
    return (
      !this.ctx.request.header('x-inertia') && this.ctx.request.accepts(['html', 'json']) === 'json'
    )
  }

  posthogIdentity() {
    const userId = this.ctx.auth?.user ? String(this.ctx.auth.user.id) : undefined
    const headerDistinctId = this.ctx.request.header('x-posthog-distinct-id')?.trim() || undefined
    const sessionId = this.ctx.request.header('x-posthog-session-id')?.trim() || undefined
    return {
      userId,
      distinctId: userId ?? headerDistinctId,
      sessionId,
    }
  }

  isDisconnected(): boolean {
    const incoming = this.ctx.request.request
    return (
      incoming.readableAborted ||
      (incoming.destroyed && !incoming.complete && !incoming.readableEnded) ||
      this.ctx.response.response.destroyed
    )
  }

  isAbortError(error: unknown): boolean {
    if (!error || typeof error !== 'object') return false
    const { code, message, name } = error as { code?: unknown; message?: unknown; name?: unknown }
    if (code === 'ECONNRESET' && message === 'aborted') return true
    if (!this.isDisconnected()) return false
    return (
      (typeof code === 'string' && CLIENT_ABORT_ERROR_CODES.has(code)) ||
      message === 'aborted' ||
      name === 'AbortError'
    )
  }
}
