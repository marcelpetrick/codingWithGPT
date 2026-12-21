import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import type { Authenticators } from '@adonisjs/auth/types'
import RequestLocale from '#http/request_locale'

export default class AuthMiddleware {
  async handle(
    ctx: HttpContext,
    next: NextFn,
    options: {
      guards?: (keyof Authenticators)[]
    } = {}
  ) {
    const loginRoute = RequestLocale.fromContext(ctx).url('sessions.create')
    await ctx.auth.authenticateUsing(options.guards, { loginRoute })
    return next()
  }
}
