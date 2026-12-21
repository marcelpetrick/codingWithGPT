import { AsyncLocalStorage } from 'node:async_hooks'
import { getActiveTest } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import type { PostHog } from 'posthog-node'
import type {
  CapturedPostHogEvent,
  CapturedPostHogException,
  FakePostHogContext,
} from '#tests/helpers/types'

class FakePostHog {
  #storage = new AsyncLocalStorage<FakePostHogContext>()
  events: CapturedPostHogEvent[] = []
  exceptions: CapturedPostHogException[] = []

  get currentContext() {
    return this.#storage.getStore()
  }

  withContext<T>(data: FakePostHogContext, fn: () => T): T {
    return this.#storage.run(data, fn)
  }

  capture(message: {
    distinctId?: string
    event: string
    properties?: Record<string, unknown>
    options?: { process_person_profile?: boolean }
  }) {
    const context = this.#storage.getStore()
    this.events.push({
      distinctId: message.distinctId ?? context?.distinctId,
      event: message.event,
      properties: message.properties,
      options: message.options ?? context?.options,
      context,
    })
  }

  captureException(
    error: unknown,
    options?: {
      distinctId?: string
      properties?: Record<string, unknown>
      options?: { process_person_profile?: boolean }
    }
  ) {
    const context = this.#storage.getStore()
    this.exceptions.push({
      error,
      distinctId: options?.distinctId ?? context?.distinctId,
      properties: options?.properties,
      options: options?.options ?? context?.options,
      context,
    })
  }
}

export function useFakePostHog() {
  const test = getActiveTest()
  if (!test) {
    throw new Error('useFakePostHog must be called inside a test')
  }

  const fake = new FakePostHog()
  app.container.bindValue('posthog', fake as unknown as PostHog)
  test.cleanup(() => app.container.bindValue('posthog', null))

  return fake
}
