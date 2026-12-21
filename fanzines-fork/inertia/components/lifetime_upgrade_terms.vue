<script setup lang="ts">
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'

defineProps<{ plan: Data.UserPlan; annualAtCheckout?: string | null }>()

const { t } = useI18n()
</script>

<template>
  <p>
    <template v-if="plan.billingKind === 'annual' && plan.currentPeriodEnd">
      {{
        t(
          plan.cancelAtPeriodEnd || plan.status === 'canceled'
            ? 'billing.upgrade.ending'
            : 'billing.upgrade.renewing',
          { date: plan.currentPeriodEnd.formatted }
        )
      }}
    </template>
    <template v-else-if="annualAtCheckout">
      {{ annualAtCheckout }}
    </template>
    <template v-else>
      {{ t('billing.upgrade.checkRenewal') }}
    </template>
  </p>
</template>
