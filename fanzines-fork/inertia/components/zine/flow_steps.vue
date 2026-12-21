<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import type { ExportMode } from '~/composables/use_zine_editor_view'
import Icon from '~/components/ui/icon.vue'

// 1 Design → 2 Review → 3 Export (adapts to the chosen export format in Review/Ready).
const props = withDefaults(
  defineProps<{
    current: 1 | 2 | 3
    exportMode?: ExportMode
  }>(),
  {
    exportMode: 'print',
  }
)

const { t } = useI18n()

const finalStepKey = computed(() => {
  if (props.current === 1) return 'export'
  if (props.exportMode === 'digital') return 'digital'
  if (props.exportMode === 'social') return 'social'
  return 'print'
})

const steps = computed(() => ['design', 'review', finalStepKey.value] as const)
</script>

<template>
  <ol class="steps" :aria-label="t('editor.steps.label')" data-testid="flow-steps">
    <li
      v-for="(step, index) in steps"
      :key="index"
      class="step"
      :class="{
        'is-done': index + 1 < current,
        'is-current': index + 1 === current,
      }"
      :aria-current="index + 1 === current ? 'step' : undefined"
    >
      <span class="badge">
        <Icon v-if="index + 1 < current" name="i-lucide-check" aria-hidden="true" />
        <template v-else>{{ index + 1 }}</template>
      </span>
      <span class="label">{{ t(`editor.steps.${step}`) }}</span>
    </li>
  </ol>
</template>

<style scoped>
.steps {
  display: flex;
  align-items: center;
  margin: 0;
  padding: 0;
  list-style: none;
}

.step {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--mc-muted);
  font-size: 13px;
  font-weight: 500;
  line-height: 18px;
  white-space: nowrap;
}

.step + .step::before {
  width: 24px;
  height: 1px;
  margin: 0 4px 0 12px;
  background: var(--mc-line);
  content: '';
}

.badge {
  display: grid;
  width: 22px;
  height: 22px;
  place-items: center;
  border-radius: 50%;
  background: var(--mc-surface);
  box-shadow: inset 0 0 0 1px var(--mc-line);
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
}

.badge .iconify {
  width: 12px;
  height: 12px;
}

.step.is-done {
  color: var(--mc-ink);
}

.step.is-done .badge {
  background: var(--mc-mat);
  box-shadow: none;
  color: var(--mc-mat-text);
}

.step.is-current {
  color: var(--mc-ink);
  font-weight: 700;
}

.step.is-current .badge {
  background: var(--mc-ink);
  box-shadow: none;
  color: var(--mc-bg);
}

@media (max-width: 1279.98px) {
  .step {
    gap: 6px;
    font-size: 12.5px;
  }

  .step + .step::before {
    width: 14px;
    margin: 0 2px 0 8px;
  }
}

@media (max-width: 1023.98px) {
  .steps {
    max-width: 100%;
    flex-wrap: wrap;
    row-gap: 8px;
  }

  .step + .step::before {
    width: 12px;
    margin: 0 0 0 8px;
  }
}

@media (max-width: 480px) {
  .steps {
    width: 100%;
    justify-content: space-between;
    gap: 8px;
  }

  .step {
    flex-direction: column;
    text-align: center;
    white-space: normal;
  }

  .step + .step::before {
    display: none;
  }
}
</style>
