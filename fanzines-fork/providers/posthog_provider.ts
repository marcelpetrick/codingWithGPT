import { PostHog } from 'posthog-node'
import type { ApplicationService } from '@adonisjs/core/types'
import logger from '@adonisjs/core/services/logger'
import env from '#start/env'
import posthogConfig from '#config/posthog'

declare module '@adonisjs/core/types' {
  export interface ContainerBindings {
    posthog: PostHog | null
  }
}

export default class PostHogProvider {
  #app: ApplicationService
  #client: PostHog | null = null

  constructor(app: ApplicationService) {
    this.#app = app
  }

  register() {
    this.#app.container.bind('posthog', () => this.#client)
  }

  async ready() {
    if (this.#app.inTest || this.#app.getMode() !== 'run') {
      return
    }

    if (!posthogConfig.projectToken && !posthogConfig.host) {
      return
    }

    if (!posthogConfig.projectToken) {
      logger.warn(
        'POSTHOG_HOST is set but POSTHOG_PROJECT_TOKEN is missing; PostHog server tracking is disabled until both are configured'
      )
      return
    }

    if (!posthogConfig.host) {
      logger.warn(
        'POSTHOG_PROJECT_TOKEN is set but POSTHOG_HOST is missing; PostHog server tracking is disabled until both are configured'
      )
      return
    }

    const client = new PostHog(posthogConfig.projectToken, {
      host: posthogConfig.host,
      enableExceptionAutocapture: true,
    })

    // Webhooks also need the deployment host for production-only insights.
    await client.register({ $host: new URL(env.get('APP_URL')).host })

    client.on('error', (error) => {
      logger.error({ err: error }, 'PostHog background error')
    })

    this.#client = client
  }

  async shutdown() {
    if (!this.#client) {
      return
    }

    const client = this.#client
    this.#client = null
    await client.shutdown()
  }
}
