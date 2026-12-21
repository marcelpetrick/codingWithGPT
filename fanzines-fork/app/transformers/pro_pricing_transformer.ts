import { inject } from '@adonisjs/core'
import { HttpContext } from '@adonisjs/core/http'
import { BaseTransformer } from '@adonisjs/core/transformers'
import type ProPricing from '#pricing/pro_pricing'

export default class ProPricingTransformer extends BaseTransformer<ProPricing> {
  @inject()
  toObject({ i18n }: HttpContext) {
    const annual = this.resource.price('annual')
    const once = this.resource.price('once')
    return {
      free: this.resource.format(0, i18n),
      annual: { raw: annual, formatted: this.resource.format(annual.amount, i18n) },
      once: { raw: once, formatted: this.resource.format(once.amount, i18n) },
    }
  }
}
