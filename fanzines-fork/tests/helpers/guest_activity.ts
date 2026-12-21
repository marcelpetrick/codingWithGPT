import { Secret } from '@adonisjs/core/helpers'
import { getActiveTest } from '@japa/runner'
import posthogConfig from '#config/posthog'

export function interceptGuestActivity() {
  const original = { ...posthogConfig }
  const originalFetch = globalThis.fetch
  const host = 'https://activity.invalid'
  const reply = {
    status: 200,
    columns: [
      'editor_sessions',
      'editing_sessions',
      'images_imported',
      'file_exports',
      'median_images',
      'median_bytes',
    ],
    rows: [[65, 32, 217, 14, 8, 2621440]] as (number | null)[][],
  }
  posthogConfig.uiHost = host
  posthogConfig.projectId = '12345'
  posthogConfig.endpointApiKey = new Secret('test-activity-key')
  // Only replace the external PostHog endpoint. Inertia still calls the real admin route.
  globalThis.fetch = async (input, init) => {
    const url = String(input)
    if (URL.parse(url)?.origin !== host) return originalFetch(input, init)
    const endpoint = host + '/api/projects/12345/endpoints/guest_editor_activity_7d/run'
    if (url !== endpoint || init?.method !== 'POST') return new Response(null, { status: 404 })
    if (new Headers(init.headers).get('authorization') !== 'Bearer test-activity-key')
      return new Response(null, { status: 401 })
    return Response.json(
      {
        columns: reply.columns,
        results: reply.rows,
        last_refresh: '2026-12-20T13:45:00.123456Z',
        query: 'private-query-text',
      },
      { status: reply.status }
    )
  }
  getActiveTest()!.cleanup(() => {
    globalThis.fetch = originalFetch
    Object.assign(posthogConfig, original)
  })
  return reply
}
