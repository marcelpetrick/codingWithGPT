import { STATUS_CODES } from 'node:http'
import app from '@adonisjs/core/services/app'
import { type HttpContext, ExceptionHandler } from '@adonisjs/core/http'
import type { StatusPageRange, StatusPageRenderer } from '@adonisjs/core/types/http'
import { getCurrentSpan } from '@adonisjs/otel/helpers'
import ClientConnection from '#http/client_connection'

export default class HttpExceptionHandler extends ExceptionHandler {
  protected debug = !app.inProduction
  protected renderStatusPages = app.inProduction
  protected ignoreStatuses = [400, 401, 403, 404, 409, 410, 422, 429]

  protected statusPages: Record<StatusPageRange, StatusPageRenderer> = {
    '404': (_, ctx) => {
      ctx.response.header('X-Robots-Tag', 'noindex, nofollow')
      const { inertia } = ctx as Partial<HttpContext>
      return inertia ? inertia.render('errors/not_found', {}) : '<p>Not Found</p>'
    },
    '500..599': (error, ctx) => {
      ctx.response.header('X-Robots-Tag', 'noindex, nofollow')
      const rawStatus = (error as { status?: unknown })?.status
      const status = typeof rawStatus === 'number' ? rawStatus : 500
      const { inertia } = ctx as Partial<HttpContext>
      return inertia
        ? inertia.render('errors/server_error', { status })
        : `<p>${STATUS_CODES[status] ?? 'Internal Server Error'}</p>`
    },
  }

  async handle(error: unknown, ctx: HttpContext) {
    if (new ClientConnection(ctx).isAbortError(error)) {
      // flow-allow response.md: Aborted client connections cannot receive an Inertia page or redirect
      ctx.response.status(499)
      return
    }
    return super.handle(error, ctx)
  }

  async report(error: unknown, ctx: HttpContext) {
    if (new ClientConnection(ctx).isAbortError(error)) return
    await super.report(error, ctx)

    const httpError = this.toHttpError(error)
    if (!this.shouldReport(httpError)) return

    const posthog = await app.container.make('posthog')
    if (!posthog) return

    const { userId, distinctId, sessionId } = new ClientConnection(ctx).posthogIdentity()
    const spanContext = getCurrentSpan()?.spanContext()
    const hasValidSpanContext = Boolean(
      spanContext?.traceId &&
      spanContext?.spanId &&
      !/^0+$/.test(spanContext.traceId) &&
      !/^0+$/.test(spanContext.spanId)
    )

    posthog.captureException(error, {
      ...(distinctId ? { distinctId } : {}),
      ...(!userId ? { options: { process_person_profile: false } } : {}),
      properties: {
        app: 'fanzines',
        surface: 'server',
        route_name: ctx.route?.name,
        http_method: ctx.request.method(),
        route_path: ctx.request.url(false),
        status_code: httpError.status,
        ...(sessionId ? { $session_id: sessionId } : {}),
        ...(hasValidSpanContext
          ? { $trace_id: spanContext!.traceId, $span_id: spanContext!.spanId }
          : {}),
      },
    })
  }
}
