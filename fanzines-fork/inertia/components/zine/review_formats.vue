<script setup lang="ts">
import { useId } from 'vue'
import Icon from '~/components/ui/icon.vue'
import { useI18n } from '~/composables/use_i18n'
import { useZineEditorView } from '~/composables/use_zine_editor_view'
import { useZineExport } from '~/composables/use_zine_export'

defineProps<{ compact?: boolean }>()

const id = useId()
const { t } = useI18n()
const { exportMode, selectExportMode } = useZineEditorView()
const { isExporting } = useZineExport()

const formats = [
  { mode: 'print', icon: 'i-lucide-printer', title: 'printFormatTitle', help: 'printFormatHelp' },
  { mode: 'digital', icon: 'i-lucide-book-open', title: 'digital.title', help: 'digital.help' },
  { mode: 'social', icon: 'i-lucide-images', title: 'social.title', help: 'social.help' },
] as const
</script>

<template>
  <div class="formats" :class="{ 'is-compact': compact }">
    <h2 v-if="!compact" class="ed-display">{{ t('editor.review.formatLabel') }}</h2>
    <div class="ed-choice" role="radiogroup" :aria-label="t('editor.review.formatLabel')">
      <label
        v-for="format in formats"
        :key="format.mode"
        class="ed-choice-item"
        :class="{ 'is-active': exportMode === format.mode }"
      >
        <input
          type="radio"
          :name="id"
          :value="format.mode"
          :checked="exportMode === format.mode"
          :aria-describedby="`${id}-${format.mode}`"
          :disabled="isExporting"
          @change="selectExportMode(format.mode)"
        />
        <Icon v-if="!compact" :name="format.icon" aria-hidden="true" />
        <span>{{ t(`editor.review.${format.title}`) }}</span>
      </label>
    </div>
    <p
      v-for="format in formats"
      v-show="exportMode === format.mode"
      :id="`${id}-${format.mode}`"
      :key="format.mode"
    >
      {{ t(`editor.review.${format.help}`) }}
    </p>
  </div>
</template>

<style scoped>
.formats {
  display: grid;
  width: 100%;
  gap: 8px;
}

.ed-choice {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.ed-choice-item {
  flex-direction: column;
  padding: 8px 4px;
  line-height: 16px;
  text-align: center;
  white-space: normal;
  text-wrap: balance;
}

.ed-choice-item span {
  display: grid;
  min-height: 32px;
  align-items: center;
}

.ed-choice-item input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}

.ed-choice-item input:disabled {
  cursor: default;
}

.ed-choice-item .iconify {
  width: 17px;
  height: 17px;
}

.ed-choice-item.is-active .iconify {
  color: var(--mc-accent);
}

.formats p {
  margin: 0;
  color: var(--mc-muted);
  font-size: 12.5px;
  line-height: 1.4;
}

.formats.is-compact {
  gap: 6px;
}

.is-compact .ed-choice-item {
  min-height: 44px;
  padding-block: 4px;
}
</style>
