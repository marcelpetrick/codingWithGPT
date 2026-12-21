import { inject } from '@adonisjs/core'
import string from '@adonisjs/core/helpers/string'
import type { HttpContext } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'
import logger from '@adonisjs/core/services/logger'
import { cloudflareConfig } from '#config/app'
import billingConfig from '#config/billing'
import BillingUnavailableException from '#exceptions/billing_unavailable_exception'
import RequestLocale from '#http/request_locale'
import UserEntitlement from '#models/user_entitlement'
import ProPricing from '#pricing/pro_pricing'
import PolarGatewayService from '#services/polar_gateway_service'
import env from '#start/env'
import { createBillingCheckoutValidator } from '#validators/billing'
import { BillingKind } from '#values/billing_kind'
import { EntitlementStatus } from '#values/entitlement_status'

export default class BillingCheckoutsController {
  @inject()
  async store(
    { auth, i18n, inertia, request, response, session }: HttpContext,
    polarGateway: PolarGatewayService
  ) {
    const user = auth.getUserOrFail()
    const { plan, headers, expectedPrice } = await request.validateUsing(
      createBillingCheckoutValidator
    )

    const entitlement = await UserEntitlement.forUser(user.id)
    if (entitlement?.billingKind === BillingKind.LIFETIME && entitlement.hasActivePro()) {
      session.flash('error', i18n.t('billing.errors.alreadyLifetime'))
      return response.redirect().back()
    }

    const hasAnnual = entitlement?.billingKind === BillingKind.ANNUAL && entitlement.hasActivePro()
    if (plan === 'annual' && hasAnnual) {
      session.flash('error', i18n.t('billing.errors.alreadyAnnual'))
      return response.redirect().back()
    }

    const productId = billingConfig.products[plan]
    if (!productId) {
      logger.error({ plan }, 'Polar product ID is not configured')
      throw new BillingUnavailableException()
    }

    const pricing = await ProPricing.forCountry(headers['cf-ipcountry'])
    const prices = pricing.checkoutPrices(plan)
    const [price] = prices
    const locale = new RequestLocale(i18n.locale)
    if (
      !expectedPrice ||
      price.currency !== expectedPrice.currency ||
      price.amount !== expectedPrice.amount
    ) {
      logger.warn(
        {
          userId: user.id,
          plan,
          country: headers['cf-ipcountry'] ?? null,
          expectedCurrency: expectedPrice?.currency ?? null,
          expectedAmount: expectedPrice?.amount ?? null,
          actualCurrency: price.currency,
          actualAmount: price.amount,
        },
        'Rejected billing checkout due to price mismatch'
      )
      session.flash('error', i18n.t('billing.errors.priceChanged'))
      return locale.redirect(response, 'pro_pages.show')
    }

    const upgradeId = hasAnnual ? string.uuid() : null
    const qs = upgradeId ? { checkout: 'lifetime-upgrade', upgradeId } : { checkout: 'success' }
    const zinesPath = locale.url('zines.index', { qs })

    const checkout = await polarGateway.createCheckout({
      userId: user.id,
      email: user.email,
      name: user.fullName,
      productId,
      prices,
      customerIpAddress: cloudflareConfig.trustHeaders ? headers['cf-connecting-ip'] : undefined,
      successUrl: new URL(zinesPath, env.get('APP_URL')).toString(),
      locale: locale.meta().language,
    })

    // The paid webhook replaces the annual entitlement. Keep only the latest
    // checkout notice in this session, without sending billing details to Polar.
    if (upgradeId && entitlement) {
      const ending =
        entitlement.cancelAtPeriodEnd || entitlement.status === EntitlementStatus.CANCELED
      session.put('lifetimeUpgrade', {
        userId: user.id,
        upgradeId,
        price: pricing.format(price.amount, i18n),
        notice: entitlement.currentPeriodEnd
          ? i18n.t(ending ? 'billing.upgrade.wasEnding' : 'billing.upgrade.wasRenewing', {
              date: i18n.formatDate(entitlement.currentPeriodEnd, { dateStyle: 'medium' }),
            })
          : null,
      })
    }

    const posthog = await app.container.make('posthog')
    posthog?.capture({
      distinctId: String(user.id),
      event: 'checkout_started',
      properties: { app: 'fanzines', surface: 'server', plan },
    })

    return inertia.location(checkout.url)
  }
}
