import { inject } from '@adonisjs/core'
import string from '@adonisjs/core/helpers/string'
import { HttpContext } from '@adonisjs/core/http'
import { BaseTransformer } from '@adonisjs/core/transformers'
import type { Infer } from '@vinejs/vine/types'
import type { guestActivityValidator } from '#validators/guest_activity'

export default class GuestActivityTransformer extends BaseTransformer<
  Infer<typeof guestActivityValidator>
> {
  @inject()
  toObject({ i18n }: HttpContext) {
    const { last_refresh: updated, results } = this.resource
    const [sessions, edited, imported, exports, medianImages, medianBytes] = results[0]
    const count = (raw: number) => ({ raw, formatted: i18n.formatNumber(raw) })
    return {
      sessions: count(sessions),
      edited: count(edited),
      imported: count(imported),
      exports: count(exports),
      medianImages: medianImages === null ? null : count(medianImages),
      medianBytes:
        medianBytes === null
          ? null
          : {
              raw: medianBytes,
              formatted: string.bytes.format(medianBytes) ?? '0 B',
            },
      updated: {
        raw: updated.toISO(),
        formatted: i18n.formatDate(updated, {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone: 'UTC',
        }),
      },
    }
  }
}
