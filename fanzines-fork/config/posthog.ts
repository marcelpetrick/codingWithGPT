import env from '#start/env'

const rawHost = env.get('POSTHOG_HOST')?.trim().replace(/\/+$/, '') ?? ''

let parsedHost: URL | null = null
if (rawHost) {
  try {
    parsedHost = new URL(rawHost)
  } catch {
    parsedHost = null
  }
}

const REGION_HOSTS: Record<string, { assets: string; ui: string }> = {
  'us.i.posthog.com': { assets: 'https://us-assets.i.posthog.com', ui: 'https://us.posthog.com' },
  'eu.i.posthog.com': { assets: 'https://eu-assets.i.posthog.com', ui: 'https://eu.posthog.com' },
}

const hostname = parsedHost?.hostname.toLowerCase() ?? ''
const origin = parsedHost?.origin ?? rawHost
const region = REGION_HOSTS[hostname]

const posthogConfig = {
  projectToken: env.get('POSTHOG_PROJECT_TOKEN')?.trim() ?? '',
  projectId: env.get('POSTHOG_PROJECT_ID')?.trim() ?? '',
  endpointApiKey: env.get('POSTHOG_ENDPOINT_API_KEY'),
  supportApiKey: env.get('POSTHOG_SUPPORT_API_KEY'),
  supportEmailConfigId: env.get('POSTHOG_SUPPORT_EMAIL_CONFIG_ID')?.trim() ?? '',
  host: rawHost,
  proxyPath: '/ingest',
  creatorSurveys:
    env.get('NODE_ENV') === 'production' &&
    env.get('APP_ENV') === 'production' &&
    new URL(env.get('APP_URL')).origin === 'https://fanzines.app',
  assetsHost: !rawHost ? '' : (region?.assets ?? origin),
  uiHost: !rawHost ? '' : (region?.ui ?? origin),
  isEnabled() {
    return Boolean(this.projectToken && this.host)
  },
}

export default posthogConfig
