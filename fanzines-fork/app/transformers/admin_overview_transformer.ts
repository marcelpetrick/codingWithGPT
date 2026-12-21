import { inject } from '@adonisjs/core'
import string from '@adonisjs/core/helpers/string'
import { HttpContext } from '@adonisjs/core/http'
import { BaseTransformer } from '@adonisjs/core/transformers'

export default class AdminOverviewTransformer extends BaseTransformer<{
  users: number
  images: number
  bytes: number
  statuses: { draft: number; active: number; unpublished: number; taken_down: number }
}> {
  @inject()
  toObject({ i18n }: HttpContext) {
    const { users, images, bytes, statuses } = this.resource
    const total = Object.values(statuses).reduce((sum, count) => sum + count, 0)
    const count = (raw: number) => ({ raw, formatted: i18n.formatNumber(raw) })
    return {
      users: count(users),
      images: count(images),
      imageBytes: { raw: bytes, formatted: string.bytes.format(bytes) ?? '0 B' },
      zines: count(total),
      statuses: {
        draft: count(statuses.draft),
        active: count(statuses.active),
        unpublished: count(statuses.unpublished),
        taken_down: count(statuses.taken_down),
      },
    }
  }
}
