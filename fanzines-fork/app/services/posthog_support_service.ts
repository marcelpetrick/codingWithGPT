import encryption from '@adonisjs/core/services/encryption'
import logger from '@adonisjs/core/services/logger'
import posthogConfig from '#config/posthog'
import { SUPPORT_TOPIC_LABELS } from '#values/support'
import type { SupportMessageSubmission } from '../../types/support.js'

const REQUEST_TIMEOUT_MS = 10_000
const UUID_PATTERN = /^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i

export default class PosthogSupportService {
  isConfigured(): boolean {
    const { uiHost, projectId, supportApiKey, supportEmailConfigId } = posthogConfig
    return Boolean(
      uiHost.startsWith('https://') &&
      /^[1-9]\d*$/.test(projectId) &&
      supportApiKey?.release().trim() &&
      supportEmailConfigId
    )
  }

  async submitMessage(input: SupportMessageSubmission): Promise<string | null> {
    if (!this.isConfigured()) return null

    // Compose emails the recipient immediately. Keep free text in a private note only.
    // Distinguish different requests while allowing PostHog to deduplicate identical retries.
    const reference = encryption.blindIndex(JSON.stringify(input), 'support-ticket').slice(0, 12)
    const ticket = await this.#post('compose/', {
      recipient_email: input.email,
      recipient_distinct_id: input.userId?.toString() ?? `support_${reference}`,
      email_config_id: posthogConfig.supportEmailConfigId,
      email_subject: `${input.subject} [${reference}]`,
      message: input.acknowledgement,
      tags: ['support-form', input.topic],
    })
    if (!ticket) return null

    const note = await this.#post(`${ticket.id}/notes/`, { message: this.#formatMessage(input) })
    if (note?.is_private !== true) {
      logger.warn({ ticketId: ticket.id }, 'PostHog Support could not confirm the private note')
      return null
    }
    return ticket.id
  }

  async #post(path: string, payload: Record<string, unknown>) {
    const { uiHost, projectId, supportApiKey } = posthogConfig
    const endpoint = `${uiHost}/api/projects/${projectId}/conversations/tickets/${path}`
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'Authorization': `Bearer ${supportApiKey!.release().trim()}`,
        },
        body: JSON.stringify(payload),
        redirect: 'error',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
      if (response.status !== 200 && response.status !== 201) {
        logger.warn({ status: response.status, path }, 'PostHog Support rejected the request')
        return null
      }

      const body = (await response.json()) as { id?: unknown; is_private?: unknown } | null
      if (typeof body?.id !== 'string' || !UUID_PATTERN.test(body.id)) {
        logger.warn({ path }, 'PostHog Support returned an invalid ID')
        return null
      }
      return { id: body.id, is_private: body.is_private }
    } catch (error) {
      logger.warn({ err: error, path }, 'PostHog Support request failed')
      return null
    }
  }

  #formatMessage(input: SupportMessageSubmission): string {
    const metadata = [
      `Topic: ${SUPPORT_TOPIC_LABELS[input.topic]}`,
      `Locale: ${input.locale}`,
      ...(input.source ? [`From: ${input.source}`] : []),
      input.userId !== undefined ? 'Account: signed-in' : 'Account: guest',
      ...(input.name ? [`Name: ${input.name}`] : []),
    ]
    return `[${metadata.join(' | ')}]\n\n${input.message}`
  }
}
