import env from '#start/env'
import type { PolarEnvironment } from '../types/billing.js'

const environment: PolarEnvironment = env.get('POLAR_ENVIRONMENT') ?? 'sandbox'

const billingConfig = {
  pricingFile: new URL('../resources/pricing/pro.json', import.meta.url),
  provider: 'polar' as const,
  environment,
  apiBaseUrl:
    environment === 'production' ? 'https://api.polar.sh' : 'https://sandbox-api.polar.sh',
  accessToken: env.get('POLAR_ACCESS_TOKEN')?.trim() || undefined,
  webhookSecret: env.get('POLAR_WEBHOOK_SECRET')?.trim() || undefined,
  products: {
    annual: env.get('POLAR_PRODUCT_ANNUAL_ID')?.trim() || undefined,
    once: env.get('POLAR_PRODUCT_ONCE_ID')?.trim() || undefined,
  },
}

export default billingConfig
