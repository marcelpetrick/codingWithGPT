import app from '@adonisjs/core/services/app'
import string from '@adonisjs/core/helpers/string'
import { setAttributes } from '@adonisjs/otel/helpers'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import ClientConnection from '#http/client_connection'

export default class PosthogContextMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    const posthog = await app.container.make('posthog')
    if (!posthog) {
      return next()
    }

    const identity = new ClientConnection(ctx).posthogIdentity()
    const distinctId = identity.distinctId || string.uuid()

    setAttributes({
      posthogDistinctId: distinctId,
      ...(identity.sessionId ? { sessionId: identity.sessionId } : {}),
    })

    return posthog.withContext(
      {
        distinctId,
        ...(identity.sessionId ? { sessionId: identity.sessionId } : {}),
        ...(!identity.userId ? { options: { process_person_profile: false } } : {}),
      },
      () => next()
    )
  }
}
