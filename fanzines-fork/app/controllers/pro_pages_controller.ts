import type { HttpContext } from '@adonisjs/core/http'
import UserEntitlement from '#models/user_entitlement'
import ProPricing from '#pricing/pro_pricing'
import ProPricingTransformer from '#transformers/pro_pricing_transformer'
import UserPlanTransformer from '#transformers/user_plan_transformer'
import { showProValidator } from '#validators/billing'

export default class ProPagesController {
  async show({ auth, inertia, request, response }: HttpContext) {
    const { headers } = await request.validateUsing(showProValidator)
    const user = auth.user
    if (user) inertia.encryptHistory()
    response.header('Cache-Control', 'private, no-store')

    const pricing = await ProPricing.forCountry(headers['cf-ipcountry'])
    return inertia.render(
      'pro',
      {
        prices: () => ProPricingTransformer.transform(pricing),
        plan: async () => {
          if (!user) return null
          return UserPlanTransformer.transform(await UserEntitlement.forUserOrDefault(user.id))
        },
      },
      { pricing }
    )
  }
}
