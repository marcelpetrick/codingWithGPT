import { inject } from '@adonisjs/core'
import string from '@adonisjs/core/helpers/string'
import { HttpContext } from '@adonisjs/core/http'
import { BaseTransformer } from '@adonisjs/core/transformers'
import billingConfig from '#config/billing'
import type UserEntitlement from '#models/user_entitlement'
import { BillingKindSlug } from '#values/billing_kind'
import { EntitlementStatusSlug } from '#values/entitlement_status'
import { UserPlanSlug } from '#values/user_plan'

export default class UserPlanTransformer extends BaseTransformer<UserEntitlement> {
  @inject()
  toObject({ i18n }: HttpContext) {
    const isPro = this.resource.hasActivePro()
    const maxAssetBytes = this.resource.maxAssetBytes()
    const periodEnd = isPro ? this.resource.currentPeriodEnd : null

    return {
      plan: UserPlanSlug[this.resource.effectivePlan()],
      isPro,
      billingKind:
        isPro && this.resource.billingKind ? BillingKindSlug[this.resource.billingKind] : null,
      status: EntitlementStatusSlug[this.resource.effectiveStatus()],
      cancelAtPeriodEnd: isPro && Boolean(this.resource.cancelAtPeriodEnd),
      currentPeriodEnd: periodEnd
        ? {
            raw: periodEnd.toISO(),
            formatted: i18n.formatDate(periodEnd, { dateStyle: 'medium' }),
          }
        : null,
      maxBytes: {
        raw: maxAssetBytes,
        formatted: string.bytes.format(maxAssetBytes) ?? '50 MB',
      },
      canManageBilling: this.resource.isManagedBy(billingConfig.provider),
    }
  }
}
