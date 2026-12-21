/*
|--------------------------------------------------------------------------
| Environment variables service
|--------------------------------------------------------------------------
|
| The `Env.create` method creates an instance of the Env service. The
| service validates the environment variables and also cast values
| to JavaScript data types.
|
*/

import { Env } from '@adonisjs/core/env'

const r2 = {
  optional: () => process.env.DRIVE_DISK !== 'r2',
}

const cloudflareMail = {
  optional: () => process.env.MAIL_MAILER !== 'cloudflare',
}

export default await Env.create(new URL('../', import.meta.url), {
  // Node
  NODE_ENV: Env.schema.enum(['development', 'production', 'test'] as const),
  PORT: Env.schema.number(),
  HOST: Env.schema.string({ format: 'host' }),
  LOG_LEVEL: Env.schema.string(),

  // App
  APP_KEY: Env.schema.secret(),
  APP_URL: Env.schema.string({ format: 'url', tld: false }),
  APP_NAME: Env.schema.string.optional(),
  BROWSER_DRAFTS_STOPPED_AT: Env.schema.number.optional(),
  APP_VERSION: Env.schema.string.optional(),
  SOURCE_COMMIT: Env.schema.string.optional(),
  GIT_SHA: Env.schema.string.optional(),
  APP_ENV: Env.schema.enum.optional(['development', 'staging', 'production', 'test'] as const),

  // Session
  SESSION_DRIVER: Env.schema.enum(['cookie', 'memory', 'database'] as const),

  // Database
  DB_DATABASE: Env.schema.string(),

  /*
  |----------------------------------------------------------
  | Variables for configuring ally package
  |----------------------------------------------------------
  */
  GOOGLE_CLIENT_ID: Env.schema.string(),
  GOOGLE_CLIENT_SECRET: Env.schema.string(),

  /*
  |----------------------------------------------------------
  | Variables for configuring the drive package
  |----------------------------------------------------------
  */
  DRIVE_DISK: Env.schema.enum(['fs', 'r2'] as const),
  DRIVE_LOCATION: Env.schema.string.optional(),
  R2_ENDPOINT: Env.schema.string.optionalWhen(r2.optional, { format: 'url', tld: false }),
  R2_BUCKET: Env.schema.string.optionalWhen(r2.optional),
  R2_ACCESS_KEY_ID: Env.schema.string.optionalWhen(r2.optional),
  R2_SECRET_ACCESS_KEY: Env.schema.secret.optionalWhen(r2.optional),

  // Transactional email
  MAIL_MAILER: Env.schema.enum.optional(['json', 'cloudflare'] as const),
  MAIL_FROM_ADDRESS: Env.schema.string.optional({ format: 'email' }),
  MAIL_FROM_NAME: Env.schema.string.optional(),
  MAIL_REPLY_TO_ADDRESS: Env.schema.string.optional({ format: 'email' }),
  CLOUDFLARE_ACCOUNT_ID: Env.schema.string.optionalWhen(cloudflareMail.optional),
  CLOUDFLARE_EMAIL_API_TOKEN: Env.schema.secret.optionalWhen(cloudflareMail.optional),

  /*
  |----------------------------------------------------------
  | Variables for configuring PostHog analytics & error tracking
  |----------------------------------------------------------
  */
  POSTHOG_PROJECT_TOKEN: Env.schema.string.optional(),
  POSTHOG_HOST: Env.schema.string.optional(),
  POSTHOG_PROJECT_ID: Env.schema.string.optional(),
  POSTHOG_ENDPOINT_API_KEY: Env.schema.secret.optional(),
  POSTHOG_SUPPORT_API_KEY: Env.schema.secret.optional(),
  POSTHOG_SUPPORT_EMAIL_CONFIG_ID: Env.schema.string.optional(),

  /*
  |----------------------------------------------------------
  | Variables for configuring OpenTelemetry
  |----------------------------------------------------------
  */
  OTEL_EXPORTER_OTLP_ENDPOINT: Env.schema.string.optional(),
  OTEL_SAMPLING_RATIO: Env.schema.number.optional(),
  OTEL_POSTHOG_METRICS_ENABLED: Env.schema.boolean.optional(),

  /*
  |----------------------------------------------------------
  | Variables for configuring Polar.sh billing
  |----------------------------------------------------------
  */
  TRUST_CLOUDFLARE_HEADERS: Env.schema.boolean.optional(),
  POLAR_ENVIRONMENT: Env.schema.enum.optional(['sandbox', 'production'] as const),
  POLAR_ACCESS_TOKEN: Env.schema.string.optional(),
  POLAR_WEBHOOK_SECRET: Env.schema.string.optional(),
  POLAR_PRODUCT_ANNUAL_ID: Env.schema.string.optional(),
  POLAR_PRODUCT_ONCE_ID: Env.schema.string.optional(),

  /*
  |----------------------------------------------------------
  | Variables for configuring the limiter package
  |----------------------------------------------------------
  */
  LIMITER_STORE: Env.schema.enum(['database', 'memory'] as const),
})
