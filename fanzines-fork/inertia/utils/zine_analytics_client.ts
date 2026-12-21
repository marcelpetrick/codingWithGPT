import type { PostHog } from 'posthog-js'

// Capture this before PostHog patches fetch. An app image route can redirect to
// R2, where session headers would cross origins and trigger a CORS preflight.
export const fetchWithoutTracing = globalThis.fetch.bind(globalThis)

export type ZineAnalyticsValue = string | number | boolean | null | undefined
export type ZineAnalyticsProperties = Record<string, ZineAnalyticsValue>

export interface PostHogClientConfig {
  projectToken?: string
  captureTestEvents?: boolean
  host?: string
  uiHost?: string
  initialUserId?: string | null
  loadClient?: () => Promise<PostHog>
}

const RECENT_ERROR_TTL_MS = 1500
const seenErrorObjects = new WeakSet<object>()
const recentErrorKeys = new Map<string, number>()

let posthogClient: PostHog | null = null
let initPromise: Promise<PostHog | null> | null = null
let runtimeToken = ''
let runtimeHost = ''
let runtimeUiHost = ''
let pendingUserId: string | null = null

export const hasPostHogConfig = (): boolean => Boolean(runtimeToken && runtimeHost)

export const cleanAnalyticsProperties = (properties: ZineAnalyticsProperties) =>
  Object.fromEntries(Object.entries(properties).filter(([, value]) => value !== undefined))

export function normalizeAnalyticsException(error: unknown) {
  if (error instanceof Error) return error
  if (typeof error === 'string') return new Error(error)
  return new Error('Unknown client error', { cause: error })
}

function shouldSkipError(error: unknown) {
  if (error && typeof error === 'object') {
    if (seenErrorObjects.has(error)) return true
    seenErrorObjects.add(error)
  }

  const key =
    error instanceof Error
      ? `${error.name}:${error.message}:${error.stack?.split('\n')[1] ?? ''}`
      : String(error)
  const now = Date.now()
  const lastSeenAt = recentErrorKeys.get(key)
  if (lastSeenAt && now - lastSeenAt < RECENT_ERROR_TTL_MS) return true

  recentErrorKeys.set(key, now)
  for (const [recentKey, seenAt] of recentErrorKeys) {
    if (now - seenAt > RECENT_ERROR_TTL_MS) recentErrorKeys.delete(recentKey)
  }
  return false
}

export function resetZineAnalyticsClient() {
  posthogClient = null
  initPromise = null
  runtimeToken = ''
  runtimeHost = ''
  runtimeUiHost = ''
  pendingUserId = null
  recentErrorKeys.clear()
}

export function initZineAnalytics(config?: PostHogClientConfig) {
  if (typeof window === 'undefined') return

  // PostHog copies document.referrer verbatim, even when it masks the current URL.
  if (window.document?.referrer) {
    const referrer = new URL(window.document.referrer)
    if (referrer.origin === window.location.origin && referrer.searchParams.has('q')) return
  }

  if (typeof config?.projectToken === 'string') runtimeToken = config.projectToken.trim()
  if (typeof config?.host === 'string') runtimeHost = config.host.trim()
  if (typeof config?.uiHost === 'string') runtimeUiHost = config.uiHost.trim()
  if (!hasPostHogConfig() || initPromise) return

  if (config?.initialUserId !== undefined) pendingUserId = config.initialUserId

  const token = runtimeToken
  const host = runtimeHost
  const uiHost = runtimeUiHost
  const loadClient = config?.loadClient ?? (() => import('posthog-js').then((mod) => mod.default))

  initPromise = loadClient()
    .then((posthog) => {
      posthog.init(token, {
        api_host: host,
        ...(uiHost ? { ui_host: uiHost } : {}),
        defaults: '2026-08-30',
        ...(config?.captureTestEvents
          ? { opt_out_useragent_filter: true, request_batching: false, capture_pageleave: false }
          : {}),
        autocapture: {
          dom_event_allowlist: ['click'],
          // Match the public editor pages in the project's heatmap URL list.
          url_allowlist: [/^https?:\/\/[^/]+\/(?:[^/]+\/)?editor(?:[?#]|$)/],
        },
        mask_all_text: true,
        mask_all_element_attributes: true,
        person_profiles: 'always',
        capture_pageview: 'history_change',
        mask_personal_data_properties: true,
        custom_personal_data_properties: ['q'],
        persistence: 'localStorage+cookie',
        loaded() {
          posthogClient = posthog
          syncZineAnalyticsUser(pendingUserId)
        },
        disable_session_recording: false,
        session_recording: {
          maskAllInputs: true,
          maskTextSelector: '*',
          // The repeated paper texture alone can exceed the proxy's 2 MiB limit.
          blockSelector:
            'img, canvas, input[type="file"], script[data-page], .directory, .hz-grain',
          // Draft titles and share links can also appear outside text nodes.
          maskAttributeFn(name, value, element) {
            if (name === 'href' && element?.getAttribute('rel') !== 'stylesheet') return ''
            if (['title', 'aria-label', 'alt', 'content'].includes(name)) return ''
            return value
          },
        },
        disable_surveys: true,
        disable_product_tours: true,
        disable_conversations: true,
        capture_heatmaps: true,
        capture_dead_clicks: false,
        tracing_headers: [window.location.hostname],
        capture_exceptions: {
          capture_unhandled_errors: true,
          capture_unhandled_rejections: true,
          capture_console_errors: true,
        },
      })
      return posthog
    })
    .catch(() => {
      initPromise = null
      return null
    })
}

export function withPostHog(callback: (client: PostHog) => void) {
  if (typeof window === 'undefined' || !hasPostHogConfig()) return
  if (posthogClient) {
    callback(posthogClient)
    return
  }
  if (!initPromise) initZineAnalytics()
  void initPromise?.then((client) => {
    if (client) callback(client)
  })
}

export function syncZineAnalyticsUser(userId: string | null) {
  if (typeof window === 'undefined' || !hasPostHogConfig()) return
  const normalizedUserId = userId?.trim() || null
  if (!posthogClient) {
    pendingUserId = normalizedUserId
    return
  }
  if (posthogClient.get_property('$user_state') === 'identified') {
    if (posthogClient.get_distinct_id() === normalizedUserId) return
    posthogClient.reset()
  }
  if (normalizedUserId) posthogClient.identify(normalizedUserId)
}

export function captureZineException(error: unknown, properties: ZineAnalyticsProperties = {}) {
  if (!hasPostHogConfig() || shouldSkipError(error)) return
  const normalized = normalizeAnalyticsException(error)
  const payload = cleanAnalyticsProperties({
    app: 'fanzines',
    surface: 'client',
    route_path: typeof window !== 'undefined' ? window.location.pathname : undefined,
    ...properties,
  })
  withPostHog((client) => client.captureException(normalized, payload))
}
