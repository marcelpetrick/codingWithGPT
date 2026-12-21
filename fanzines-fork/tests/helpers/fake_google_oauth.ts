import { getActiveTest } from '@japa/runner'
import string from '@adonisjs/core/helpers/string'
import { HttpContext } from '@adonisjs/core/http'
import { urlFor } from '@adonisjs/core/services/url_builder'
import type { AllyUserContract, GoogleToken } from '@adonisjs/ally/types'

/**
 * Fakes the external Google OAuth provider on `ctx.ally` for the active test
 * and restores the original Ally getter on cleanup.
 */
export function useFakeGoogleOAuth(
  options: {
    accessDenied?: boolean
    stateMisMatch?: boolean
    hasError?: boolean
    userFetchFailed?: boolean
    callbackQuery?: string
    user?: Partial<AllyUserContract<GoogleToken>>
  } = {}
) {
  const test = getActiveTest()
  if (!test) {
    throw new Error('useFakeGoogleOAuth must be called inside a test')
  }

  const originalDescriptor = Object.getOwnPropertyDescriptor(HttpContext.prototype, 'ally')

  const fakeUser: AllyUserContract<GoogleToken> = {
    id: 'google-user-123',
    nickName: 'Zine Maker',
    name: 'Zine Maker',
    email: 'maker@example.com',
    avatarUrl: 'https://example.com/avatar.png',
    emailVerificationState: 'verified',
    token: {
      token: 'fake-google-token',
      type: 'bearer',
      expiresAt: new Date(Date.now() + 3600_000),
      expiresIn: 3600,
      id_token: 'fake-id-token',
      idToken: 'fake-id-token',
      grantedScopes: ['openid', 'email', 'profile'],
    },
    original: { sub: 'google-user-123' },
    ...options.user,
  }

  HttpContext.getter(
    'ally',
    function (this: HttpContext) {
      const ctx = this
      return {
        use() {
          return {
            async redirect(configure?: (request: { getParams(): { state: string } }) => void) {
              const state = string.uuid()
              configure?.({ getParams: () => ({ state }) })
              const baseUrl = urlFor('social_auth.callback', { provider: 'google' })
              const query = options.callbackQuery ?? (configure ? `state=${state}` : '')
              const callbackUrl = query ? `${baseUrl}?${query}` : baseUrl
              if ('inertia' in ctx && ctx.inertia.requestInfo().isInertiaRequest) {
                ctx.inertia.location(callbackUrl)
                return
              }

              ctx.response.redirect(callbackUrl)
            },
            accessDenied() {
              return Boolean(options.accessDenied)
            },
            stateMisMatch() {
              return Boolean(options.stateMisMatch)
            },
            hasError() {
              return Boolean(options.hasError)
            },
            getError() {
              if (options.accessDenied) return 'access_denied'
              return options.hasError ? 'server_error' : null
            },
            async user() {
              if (options.userFetchFailed) throw new Error('Google profile unavailable')
              return fakeUser
            },
          }
        },
      } as unknown as HttpContext['ally']
    },
    true
  )

  test.cleanup(() => {
    if (originalDescriptor) {
      Object.defineProperty(HttpContext.prototype, 'ally', originalDescriptor)
    }
  })

  return fakeUser
}
