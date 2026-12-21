import type { AppLocale } from '#values/locales'
import type { SupportSource, SupportTopic } from '#values/support'

export interface SupportMessageSubmission {
  topic: SupportTopic
  email: string
  name?: string
  message: string
  locale: AppLocale
  source?: SupportSource
  userId?: number
  subject: string
  acknowledgement: string
}
