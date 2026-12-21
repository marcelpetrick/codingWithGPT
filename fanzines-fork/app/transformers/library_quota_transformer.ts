import { inject } from '@adonisjs/core'
import { HttpContext } from '@adonisjs/core/http'
import string from '@adonisjs/core/helpers/string'
import { BaseTransformer } from '@adonisjs/core/transformers'
import type ZineAsset from '#models/zine_asset'

export default class LibraryQuotaTransformer extends BaseTransformer<{
  usedZines: number
  transitioning: boolean
  usedBytes: number
  hasFonts: boolean
  storage: Awaited<ReturnType<typeof ZineAsset.storageForUser>>
}> {
  #size(raw: number) {
    return { raw, formatted: string.bytes.format(raw) ?? '0 B' }
  }

  @inject()
  toObject({ i18n }: HttpContext) {
    const { usedZines, usedBytes, storage } = this.resource
    const used = this.#size(usedBytes)
    const projects: Record<number, { reclaimable: typeof used; usedBytes: typeof used }> = {}
    let pending = null
    for (const row of storage) {
      if (row.zine_id === null) {
        pending = this.#size(row.charged)
        continue
      }
      projects[row.zine_id] = {
        reclaimable: this.#size(row.exclusive),
        usedBytes: this.#size(row.usage),
      }
    }
    return {
      usedZines: { raw: usedZines, formatted: i18n.formatNumber(usedZines) },
      transitioning: this.resource.transitioning,
      usedBytes: used,
      hasFonts: this.resource.hasFonts,
      projects,
      pending,
    }
  }
}
