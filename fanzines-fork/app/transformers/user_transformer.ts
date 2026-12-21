import { inject } from '@adonisjs/core'
import string from '@adonisjs/core/helpers/string'
import { HttpContext } from '@adonisjs/core/http'
import type User from '#models/user'
import { BaseTransformer } from '@adonisjs/core/transformers'

export default class UserTransformer extends BaseTransformer<User> {
  toObject() {
    return this.pick(this.resource, ['id', 'fullName', 'email', 'createdAt', 'updatedAt'])
  }

  forCatalog() {
    return this.pick(this.resource, ['id', 'fullName', 'email'])
  }

  @inject()
  async forAdmin({ i18n }: HttpContext) {
    const { isPro, maxAssetBytes } = await this.resource.limits()
    const zineCount = Number(this.resource.$extras.zines_count)
    const usedBytes = Number(this.resource.$extras.usedBytes ?? 0)
    return {
      ...this.forCatalog(),
      isPro,
      zineCount: { raw: zineCount, formatted: i18n.formatNumber(zineCount) },
      usedBytes: { raw: usedBytes, formatted: string.bytes.format(usedBytes) ?? '0 B' },
      maxBytes: { raw: maxAssetBytes, formatted: string.bytes.format(maxAssetBytes) ?? '0 B' },
      joined: {
        raw: this.resource.createdAt.toISO(),
        formatted: i18n.formatDate(this.resource.createdAt, { dateStyle: 'medium' }),
      },
    }
  }
}
