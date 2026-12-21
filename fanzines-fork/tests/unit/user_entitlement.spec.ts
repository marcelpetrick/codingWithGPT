import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import UserEntitlement from '#models/user_entitlement'
import { BillingKind } from '#values/billing_kind'
import { EntitlementStatus } from '#values/entitlement_status'
import { UserPlan } from '#values/user_plan'

const NOW = DateTime.utc(2026, 12, 11, 22, 0, 0)
const EXPECTED_FREE_BYTES = 50 * 1024 * 1024
const EXPECTED_PRO_BYTES = 1024 * 1024 * 1024

test.group('UserEntitlement state resolution', () => {
  test('{label}')
    .with([
      {
        label: 'default free user gets Free limits',
        plan: UserPlan.FREE,
        billingKind: null,
        status: EntitlementStatus.ACTIVE,
        currentPeriodEnd: null,
        expectedPro: false,
        expectedStatus: EntitlementStatus.ACTIVE,
      },
      {
        label: 'active lifetime Pro stays active without period end',
        plan: UserPlan.PRO,
        billingKind: BillingKind.LIFETIME,
        status: EntitlementStatus.ACTIVE,
        currentPeriodEnd: null,
        expectedPro: true,
        expectedStatus: EntitlementStatus.ACTIVE,
      },
      {
        label: 'refunded or revoked lifetime Pro drops to Free',
        plan: UserPlan.PRO,
        billingKind: BillingKind.LIFETIME,
        status: EntitlementStatus.EXPIRED,
        currentPeriodEnd: null,
        expectedPro: false,
        expectedStatus: EntitlementStatus.EXPIRED,
      },
      {
        label: 'active annual Pro with future period end stays active',
        plan: UserPlan.PRO,
        billingKind: BillingKind.ANNUAL,
        status: EntitlementStatus.ACTIVE,
        currentPeriodEnd: NOW.plus({ days: 10 }),
        expectedPro: true,
        expectedStatus: EntitlementStatus.ACTIVE,
      },
      {
        label: 'active annual Pro with missing period end drops to Free',
        plan: UserPlan.PRO,
        billingKind: BillingKind.ANNUAL,
        status: EntitlementStatus.ACTIVE,
        currentPeriodEnd: null,
        expectedPro: false,
        expectedStatus: EntitlementStatus.EXPIRED,
      },
      {
        label: 'canceled annual Pro with future period end stays active until expiry',
        plan: UserPlan.PRO,
        billingKind: BillingKind.ANNUAL,
        status: EntitlementStatus.CANCELED,
        currentPeriodEnd: NOW.plus({ hours: 1 }),
        expectedPro: true,
        expectedStatus: EntitlementStatus.CANCELED,
      },
      {
        label: 'annual Pro at exact period end boundary lapses to Free',
        plan: UserPlan.PRO,
        billingKind: BillingKind.ANNUAL,
        status: EntitlementStatus.ACTIVE,
        currentPeriodEnd: NOW,
        expectedPro: false,
        expectedStatus: EntitlementStatus.EXPIRED,
      },
      {
        label: 'revoked annual Pro with future period end drops immediately to Free',
        plan: UserPlan.PRO,
        billingKind: BillingKind.ANNUAL,
        status: EntitlementStatus.EXPIRED,
        currentPeriodEnd: NOW.plus({ days: 30 }),
        expectedPro: false,
        expectedStatus: EntitlementStatus.EXPIRED,
      },
      {
        label: 'manual comped Pro with no billing kind stays active when status is active',
        plan: UserPlan.PRO,
        billingKind: null,
        status: EntitlementStatus.ACTIVE,
        currentPeriodEnd: null,
        expectedPro: true,
        expectedStatus: EntitlementStatus.ACTIVE,
      },
    ])
    .run(({ assert }, row) => {
      const entitlement = UserEntitlement.defaultFreeFor(1)
      entitlement.plan = row.plan
      entitlement.billingKind = row.billingKind
      entitlement.status = row.status
      entitlement.currentPeriodEnd = row.currentPeriodEnd

      assert.equal(entitlement.hasActivePro(NOW), row.expectedPro)
      assert.equal(entitlement.effectivePlan(NOW), row.expectedPro ? UserPlan.PRO : UserPlan.FREE)
      assert.equal(entitlement.effectiveStatus(NOW), row.expectedStatus)
      assert.equal(
        entitlement.maxAssetBytes(NOW),
        row.expectedPro ? EXPECTED_PRO_BYTES : EXPECTED_FREE_BYTES
      )
    })
})
