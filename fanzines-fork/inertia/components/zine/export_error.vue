<script setup lang="ts">
import { onMounted, ref } from 'vue'
import LocalizedLink from '~/components/localized_link.vue'
import Icon from '~/components/ui/icon.vue'
import { useI18n } from '~/composables/use_i18n'

defineProps<{ message: string }>()

const { t } = useI18n()
const container = ref<HTMLElement>()
onMounted(() => container.value?.scrollIntoView({ block: 'nearest' }))
</script>

<template>
  <div ref="container" class="error">
    <Icon class="error-icon" name="i-lucide-triangle-alert" aria-hidden="true" />
    <div class="error-body">
      <p class="error-message" role="alert">{{ message }}</p>
      <LocalizedLink
        to="support"
        :qs="{ topic: 'export', from: 'editor' }"
        target="_blank"
        rel="noopener noreferrer"
        class="error-help"
      >
        <span>{{ t('editor.export.needHelp') }}</span>
        <Icon class="error-help-icon" name="i-lucide-external-link" aria-hidden="true" />
      </LocalizedLink>
    </div>
  </div>
</template>

<style scoped>
.error {
  /* Keep the adjacent download action in view in short panels and dialogs. */
  scroll-margin-block: 64px;
  flex: none;
  display: flex;
  gap: 10px;
  padding: 12px;
  border: 1px solid rgb(232 97 47 / 45%);
  border-radius: 6px;
  background: #fff5f0;
  color: var(--mc-ink);
  font-size: 13px;
  line-height: 1.4;
}

.error-icon {
  flex: none;
  width: 16px;
  height: 16px;
  margin-top: 1px;
  color: var(--mc-accent-hover);
}

.error-body {
  display: flex;
  min-width: 0;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.error-message {
  margin: 0;
}

.error-help {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--mc-mat);
  font-size: 12.5px;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.error-help:hover {
  color: var(--mc-accent-hover);
}

.error-help-icon {
  flex: none;
  width: 12px;
  height: 12px;
}
</style>
