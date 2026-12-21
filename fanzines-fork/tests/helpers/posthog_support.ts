import { getActiveTest } from '@japa/runner'
import { Secret } from '@adonisjs/core/helpers'
import string from '@adonisjs/core/helpers/string'
import posthogConfig from '#config/posthog'
import type { CapturedSupportTicket, InterceptPosthogSupportOptions } from '#tests/helpers/types'

export function interceptPosthogSupport(options: InterceptPosthogSupportOptions = {}) {
  const originalFetch = globalThis.fetch
  const originalConfig = { ...posthogConfig }
  const host = 'https://posthog.invalid'
  const tickets: CapturedSupportTicket[] = []

  posthogConfig.uiHost = host
  posthogConfig.projectId = '12345'
  posthogConfig.supportApiKey = new Secret('test-support-key')
  posthogConfig.supportEmailConfigId = 'sender-id'

  globalThis.fetch = (async (input, init) => {
    const url = String(input)
    if (!url.startsWith(`${host}/`)) {
      return originalFetch(input, init)
    }

    if (options.failNetwork) {
      throw new Error('PostHog Support network unavailable')
    }

    const headers = new Headers(init?.headers)
    if (init?.method !== 'POST' || headers.get('authorization') !== 'Bearer test-support-key') {
      return new Response(null, { status: 401 })
    }

    const base = `${host}/api/projects/12345/conversations/tickets/`
    const body = JSON.parse(String(init.body)) as Record<string, unknown>
    if (url === `${base}compose/`) {
      const status = options.composeStatus ?? 201
      if (status >= 400 || body.email_config_id !== 'sender-id') {
        return new Response(null, { status: status >= 400 ? status : 400 })
      }
      if (options.invalidTicket) return Response.json({ id: '../' })
      const existing = tickets.find(
        (ticket) =>
          ticket.email.email_subject === body.email_subject &&
          ticket.email.recipient_email === body.recipient_email
      )
      if (existing) return Response.json({ id: existing.id, ticket_number: 1 })

      const id = string.uuid()
      tickets.push({ id, email: body, notes: [] })
      return Response.json({ id, ticket_number: tickets.length }, { status })
    }

    const ticket = tickets.find(({ id }) => url === `${base}${id}/notes/`)
    if (!ticket || typeof body.message !== 'string') return new Response(null, { status: 404 })
    const status = options.noteStatus ?? 201
    if (status >= 400) return new Response(null, { status })
    if (options.invalidNote) return Response.json({ id: string.uuid(), is_private: false })
    if (ticket.notes.includes(body.message)) {
      return Response.json({ id: string.uuid(), is_private: true })
    }
    ticket.notes.push(body.message)
    return Response.json({ id: string.uuid(), is_private: true }, { status })
  }) as typeof fetch

  getActiveTest()!.cleanup(() => {
    globalThis.fetch = originalFetch
    Object.assign(posthogConfig, originalConfig)
  })

  return { tickets }
}

export function extractSessionCookies(res: Response): {
  cookieHeader: string
  xsrfToken: string
} {
  const pairs = res.headers
    .getSetCookie()
    .map((header) => header.split(';')[0])
    .filter((pair): pair is string => Boolean(pair))

  const xsrfPair = pairs.find((pair) => pair.startsWith('XSRF-TOKEN='))
  const xsrfToken = xsrfPair ? decodeURIComponent(xsrfPair.slice('XSRF-TOKEN='.length)) : ''

  return {
    cookieHeader: pairs.join('; '),
    xsrfToken,
  }
}
