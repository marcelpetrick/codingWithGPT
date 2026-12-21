import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import encryption from '@adonisjs/core/services/encryption'
import RequestLocale from '#http/request_locale'
import PosthogSupportService from '#services/posthog_support_service'
import { supportRecipientLimiter } from '#start/limiter'
import { createSupportMessageValidator } from '#validators/support_message'
import {
  SUPPORT_SOURCE_SET,
  SUPPORT_TOPIC_SET,
  type SupportSource,
  type SupportTopic,
} from '#values/support'

@inject()
export default class SupportMessagesController {
  constructor(private readonly support: PosthogSupportService) {}

  async create({ auth, inertia, request, response }: HttpContext) {
    if (auth.user) {
      inertia.encryptHistory()
      response.header('Cache-Control', 'private, no-store')
    }

    const rawTopic = request.input('topic')
    const rawFrom = request.input('from')
    return inertia.render('support', {
      initialTopic:
        typeof rawTopic === 'string' && SUPPORT_TOPIC_SET.has(rawTopic)
          ? (rawTopic as SupportTopic)
          : null,
      source:
        typeof rawFrom === 'string' && SUPPORT_SOURCE_SET.has(rawFrom)
          ? (rawFrom as SupportSource)
          : null,
      supportAvailable: () => this.support.isConfigured(),
    })
  }

  async store({ auth, i18n, request, response, session }: HttpContext) {
    const payload = await request.validateUsing(createSupportMessageValidator)
    const locale = new RequestLocale(i18n.locale)
    const redirectSubmitted = () => {
      session.flash('supportSubmitted', true)
      return locale.redirect(response, 'support_messages.create')
    }

    if (payload.website?.trim()) return redirectSubmitted()

    const recipient = encryption.blindIndex(payload.email.toLowerCase(), 'support-recipient')
    await supportRecipientLimiter.consume(`support_recipient_${recipient}`)

    const ticket = await this.support.submitMessage({
      topic: payload.topic,
      email: payload.email,
      name: payload.name || undefined,
      message: payload.message,
      locale: locale.code,
      source: payload.from,
      userId: auth.user?.id,
      subject: i18n.t('support.mailto.subject', {
        topic: i18n.t(`support.form.fields.topic.options.${payload.topic}`),
      }),
      acknowledgement: i18n.t('support.acknowledgement'),
    })

    if (!ticket) {
      session.flash('supportUnavailable', true)
      return response.redirect().back()
    }
    return redirectSubmitted()
  }
}
