import string from '@adonisjs/core/helpers/string'
import app from '@adonisjs/core/services/app'
import logger from '@adonisjs/core/services/logger'
import type { HttpContext } from '@adonisjs/core/http'
import RequestLocale from '#http/request_locale'
import User from '#models/user'
import { editorCallbackValidator, redirectSocialAuthValidator } from '#validators/social_auth'
import type { AppLocale } from '#values/locales'
import type { SocialProvider } from '#values/social_providers'
import type { EditorIntent, EditorReturn } from '../../types/editor_sign_in.js'
import type { CheckoutPlanChoice } from '../../types/billing.js'

// flow-allow flow-cruddy-controllers: social-identity.md prescribes redirect and callback actions on SocialAuthController for the OAuth round-trip
export default class SocialAuthController {
  async redirect({ ally, auth, i18n, inertia, params, request, response, session }: HttpContext) {
    // A new sign-in replaces any abandoned Google round-trip.
    session.forget('auth_pro_intent')
    session.forget('auth_editor_intent')
    const payload = await request.validateUsing(redirectSocialAuthValidator)
    const targetLocale =
      RequestLocale.fromOptional(payload.locale) ?? new RequestLocale(i18n.locale)

    if (auth.user) {
      // An anonymous offline tab can explicitly save or share after the
      // browser has signed in. Resume its handoff without a second OAuth trip.
      if (payload.next === 'editor') {
        const token = string.uuid()
        session.put('auth_editor_return', {
          token,
          signIn: { key: payload.handoffKey, userId: auth.user.id },
        } satisfies EditorReturn)
        // flow-allow response.md: the offline build must make a full visit across asset versions.
        if (inertia.requestInfo().isInertiaRequest)
          return inertia.location(targetLocale.url('editor', { qs: { signIn: token } }))
        return targetLocale.redirect(response, 'editor', {
          forwardQs: false,
          qs: { signIn: token },
        })
      }
      return targetLocale.redirect(response, payload.next === 'zines' ? 'zines.index' : 'home', {
        forwardQs: false,
      })
    }

    if (payload.next === 'editor') {
      session.clearIntendedUrl()
    } else if (payload.next === 'zines') {
      session.put('auth_locale', targetLocale.code)
      session.setIntendedUrl(targetLocale.url('zines.index'))
    } else if (payload.plan) {
      session.clearIntendedUrl()
      session.put('auth_pro_intent', { plan: payload.plan, locale: targetLocale.code })
    }

    const provider = params.provider as SocialProvider
    session.put('redirect.previousUrl', request.getPreviousUrl([]))
    const social = ally.use(provider)
    if (payload.next !== 'editor') return social.redirect()

    return social.redirect((redirect) => {
      session.put('auth_editor_intent', {
        key: payload.handoffKey,
        locale: targetLocale.code,
        state: redirect.getParams().state,
      } satisfies EditorIntent)
    })
  }

  async callback({ ally, auth, params, request, response, session }: HttpContext) {
    const provider = params.provider as SocialProvider
    // Earlier editors stored a boolean and used the session's intended URL.
    const intent: true | EditorIntent | undefined = session.get('auth_editor_intent')
    const editorIntent = intent === true ? undefined : intent
    if (editorIntent) {
      // Constructing Ally consumes Google's state cookie. A stale callback must
      // leave both the active tab's cookie and its editor intent untouched.
      const { state } = await request.validateUsing(editorCallbackValidator)
      if (!editorIntent.state || state !== editorIntent.state) {
        const locale = new RequestLocale(editorIntent.locale)
        session.flash('error', locale.i18n().t('auth.errors.stateMismatch'))
        return locale.redirect(response, 'sessions.create', { forwardQs: false })
      }
    }
    session.forget('auth_editor_intent')
    const proIntent: { plan: CheckoutPlanChoice; locale: AppLocale } | undefined =
      session.pull('auth_pro_intent')
    // Login and signup pages in other tabs can change the default auth locale.
    const fallbackLocale = session.pull('auth_locale')
    const storedLocale = editorIntent?.locale ?? proIntent?.locale ?? fallbackLocale
    const authLocale = new RequestLocale(typeof storedLocale === 'string' ? storedLocale : null)
    const activeI18n = authLocale.i18n()

    const returnToEditor = (userId: number | null, error?: string) => {
      session.clearIntendedUrl()
      // A background request in another tab can consume a next-request flash.
      // Only the redirected editor can redeem this one-time result.
      const token = string.uuid()
      session.put('auth_editor_return', {
        token,
        signIn: { key: editorIntent?.key, userId },
        error,
      } satisfies EditorReturn)
      return authLocale.redirect(response, 'editor', { forwardQs: false, qs: { signIn: token } })
    }

    const failLogin = (errorKey: string) => {
      session.forget('redirect.previousUrl')
      const error = activeI18n.t(errorKey)
      if (intent) return returnToEditor(null, error)
      session.flash('error', error)
      return authLocale.redirect(response, 'sessions.create', { forwardQs: false })
    }

    if (auth.user) {
      session.forget('redirect.previousUrl')
      return authLocale.redirect(response, 'home', { forwardQs: false })
    }

    const social = ally.use(provider)
    if (social.stateMisMatch()) {
      logger.warn({ provider }, 'Social sign-in rejected due to OAuth state mismatch')
      return failLogin('auth.errors.stateMismatch')
    }
    if (social.accessDenied()) {
      logger.info({ provider }, 'Social sign-in cancelled by user')
      return failLogin('auth.errors.accessDenied')
    }
    if (social.hasError()) {
      logger.warn(
        { provider, providerError: social.getError() },
        'Social sign-in failed with OAuth provider error'
      )
      return failLogin('auth.errors.providerError')
    }

    const socialUser = await social.user().catch((error) => {
      if (!intent) throw error
      logger.warn({ provider }, 'Google could not complete editor sign-in')
      return null
    })
    // flow-allow social-identity.md: Persona's missing-email redirect cannot restore the initiating editor.
    if (!socialUser || (intent && !socialUser.email)) return failLogin('auth.errors.providerError')
    const result = await User.resolveSocialIdentity(provider, socialUser, {
      onNewUser: async (trx) => {
        if (socialUser.emailVerificationState !== 'verified') {
          return { status: 'email_unverified' as const }
        }
        const user = await User.create(
          {
            fullName: socialUser.name ?? socialUser.nickName ?? null,
            email: socialUser.email!.toLowerCase(),
          },
          { client: trx }
        )
        await user.linkSocialIdentity(provider, socialUser)
        return { status: 'signup' as const, user }
      },
    })

    if (result.status === 'email_unverified') {
      logger.warn({ provider }, 'Social sign-in rejected due to unverified email')
      return failLogin('auth.errors.unverifiedEmail')
    }
    if (result.status === 'link_required') {
      logger.warn({ provider }, 'Social sign-in rejected due to unlinked existing account')
      return failLogin('auth.errors.emailCollision')
    }

    // Only callback errors need the pre-OAuth referrer. Leaving it overrides the next redirect().back().
    session.forget('redirect.previousUrl')
    await auth.use('web').login(result.user)
    response.cookie('last_login_method', provider, { maxAge: '90d' })
    const posthog = await app.container.make('posthog')
    posthog?.capture({
      distinctId: String(result.user.id),
      event: result.status === 'signup' ? 'user_signed_up' : 'user_logged_in',
      properties: { app: 'fanzines', surface: 'server', provider, locale: authLocale.code },
      options: { process_person_profile: true },
    })

    if (intent) return returnToEditor(result.user.id)

    if (proIntent) {
      session.flash('selectedProPlan', proIntent.plan)
      return authLocale.redirect(response, 'pro_pages.show', { forwardQs: false })
    }

    return response.redirect().withQs(false).toIntended(authLocale.url('home'))
  }
}
