import { readFile } from 'node:fs/promises'
import type { I18n } from '@adonisjs/i18n'
import { cloudflareConfig } from '#config/app'
import billingConfig from '#config/billing'
import { proCatalogValidator } from '#validators/billing'
import type { CheckoutPlanChoice, ProMarket, ProPrice } from '../../types/billing.js'

// Polar's charge units differ from Intl display defaults for currencies such as COP.
// https://github.com/polarsource/polar/blob/main/server/packages/currency/src/polar_currency/__init__.py
const ZERO_DECIMAL_CURRENCIES = new Set(
  'BIF CLP DJF GNF JPY KMF KRW MGA PYG RWF VND VUV XAF XOF XPF'.split(' ')
)

export default class ProPricing {
  private constructor(
    private readonly prices: ProMarket,
    private readonly fallback: ProMarket
  ) {}

  static async catalog() {
    const contents = await readFile(billingConfig.pricingFile, 'utf8')
    const catalog = await proCatalogValidator.validate(JSON.parse(contents)).catch((cause) => {
      throw new Error('Invalid Pro pricing catalog', { cause })
    })

    const byCountry = new Map<string, ProPricing>()
    const markets = catalog.markets.map((market) => {
      const pricing = new ProPricing(market, catalog.default)
      for (const code of market.countries) {
        if (byCountry.has(code)) throw new Error(`Duplicate Pro pricing country: ${code}`)
        byCountry.set(code, pricing)
      }
      return { countries: market.countries, pricing }
    })

    return { default: new ProPricing(catalog.default, catalog.default), markets, byCountry }
  }

  static async forCountry(country?: string) {
    const catalog = await this.catalog()
    if (!cloudflareConfig.trustHeaders || !country) return catalog.default
    return catalog.byCountry.get(country) ?? catalog.default
  }

  get currency() {
    return this.prices.currency
  }

  private get fractionDigits() {
    return ZERO_DECIMAL_CURRENCIES.has(this.currency) ? 0 : 2
  }

  decimal(plan: CheckoutPlanChoice) {
    return (this.prices[plan] / 10 ** this.fractionDigits).toFixed(this.fractionDigits)
  }

  price(plan: CheckoutPlanChoice): ProPrice {
    return { currency: this.prices.currency, amount: this.prices[plan] }
  }

  checkoutPrices(plan: CheckoutPlanChoice): [ProPrice, ...ProPrice[]] {
    const price = this.price(plan)
    if (price.currency === this.fallback.currency) return [price]
    // Polar requires the organization's default currency even for ad-hoc prices.
    return [price, { currency: this.fallback.currency, amount: this.fallback[plan] }]
  }

  format(amount: number, i18n: I18n) {
    const { currency } = this.prices
    const digits = this.fractionDigits
    return i18n.formatCurrency(amount / 10 ** digits, {
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
      trailingZeroDisplay: 'stripIfInteger',
    })
  }
}
