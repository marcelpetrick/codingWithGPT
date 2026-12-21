<script setup lang="ts">
import { computed, useId } from 'vue'
import type { Data } from '@generated/data'
import Icon from '~/components/ui/icon.vue'
import { useI18n } from '~/composables/use_i18n'

const props = defineProps<{
  used: Data.LibraryQuota['usedBytes']
  max: Data.UserPlan['maxBytes']
  hasFonts?: boolean
  inTable?: boolean
}>()
const { t } = useI18n()
const storageLabel = computed(() =>
  t(props.hasFonts ? 'zines.quota.combinedStorage' : 'zines.quota.storage')
)
const warningId = useId()
const value = computed(() =>
  t('zines.quota.usage', {
    used: props.used.formatted,
    max: props.max.formatted,
  })
)
const percent = computed(() => {
  const used = props.used.raw
  const max = props.max.raw
  return max > 0 ? Math.min(100, (used / max) * 100) : 0
})
const warning = computed(() => {
  if (percent.value >= 100) return t('zines.quota.full')
  if (percent.value >= 80) return t('zines.quota.nearLimit')
  return null
})
</script>

<template>
  <div
    class="quota-item"
    :class="{ 'is-warning': warning, 'in-table': inTable }"
    role="meter"
    :aria-label="storageLabel"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-valuenow="percent"
    :aria-valuetext="value"
    :aria-describedby="warning ? warningId : undefined"
  >
    <div class="quota-text">
      <span class="quota-label">{{ storageLabel }}</span>
      <span class="quota-value">{{ value }}</span>
    </div>
    <div class="quota-bar">
      <span class="quota-fill" :style="{ width: `${percent}%` }" />
    </div>
    <p v-if="warning" :id="warningId" class="quota-warning">
      <Icon name="i-lucide-triangle-alert" aria-hidden="true" />
      {{ warning }}
    </p>
  </div>
</template>

<style scoped>
.quota-item {
  display: grid;
  align-content: start;
  gap: 6px;
}

.quota-text {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 2px 6px;
  font-size: 13px;
  font-weight: 600;
}

.quota-value {
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  font-weight: 500;
}

.quota-bar {
  height: 4px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--mc-line);
}

.quota-fill {
  display: block;
  height: 100%;
  background: var(--mc-mat);
}

.quota-item.is-warning .quota-fill {
  background: var(--mc-accent);
}

.quota-warning {
  display: flex;
  align-items: center;
  gap: 4px;
  color: #b54708;
  font-size: 12px;
  font-weight: 600;
}

.quota-warning .iconify {
  flex: none;
  width: 14px;
  height: 14px;
}

@media (min-width: 761px) {
  .in-table .quota-label {
    display: none;
  }
}

@media (max-width: 520px) {
  .quota-item:not(.in-table) .quota-text {
    flex-direction: column;
  }
}
</style>
