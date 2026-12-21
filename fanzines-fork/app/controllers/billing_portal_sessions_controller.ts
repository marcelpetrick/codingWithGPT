import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import billingConfig from '#config/billing'
import RequestLocale from '#http/request_locale'
import UserEntitlement from '#models/user_entitlement'
import PolarGatewayService from '#services/polar_gateway_service'
import env from '#start/env'

export default class BillingPortalSessionsController {
  @inject()
  async store(
    { auth, i18n, inertia, response, session }: HttpContext,
    polarGateway: PolarGatewayService
  ) {
    const user = auth.getUserOrFail()
    const entitlement = await UserEntitlement.forUser(user.id)
    if (!entitlement?.isManagedBy(billingConfig.provider)) {
      session.flash('error', i18n.t('billing.errors.noBillingAccount'))
      return response.redirect().back()
    }

    const locale = new RequestLocale(i18n.locale)
    const portalSession = await polarGateway.createCustomerPortalSession({
      externalCustomerId: String(user.id),
      returnUrl: new URL(locale.url('zines.index'), env.get('APP_URL')).toString(),
      locale: locale.meta().language,
    })
    return inertia.location(portalSession.customerPortalUrl)
  }
}
