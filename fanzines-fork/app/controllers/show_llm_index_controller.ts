import { readFile } from 'node:fs/promises'
import type { HttpContext } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'
import ProPricing from '#pricing/pro_pricing'

export default class ShowLlmIndexController {
  async handle({ response, logger }: HttpContext) {
    const index = await readFile(app.publicPath('llms.txt'), 'utf8')
    // Keep the shipped text readable while honoring catalog swaps on a running server.
    const pricing = await ProPricing.forCountry().catch((err) => {
      logger.error({ err }, 'Unable to publish default Pro prices')
      return null
    })
    response.header('Content-Type', 'text/plain; charset=utf-8')
    response.header('Cache-Control', 'public, max-age=3600')
    const priceLine = /^- \*\*Default Pro prices\*\*: .*$/m
    if (!pricing) return index.replace(priceLine, '')

    const unit = pricing.currency === 'USD' ? '$' : `${pricing.currency} `
    return index.replace(
      priceLine,
      `- **Default Pro prices**: Pro Annual ${unit}${pricing.decimal('annual')}/year, Pro Lifetime ${unit}${pricing.decimal('once')} one-time (${pricing.currency}). Regional prices vary.`
    )
  }
}
