<script setup lang="ts">
import { onMounted } from 'vue'
import { prepareOfflineEditor, usePwa } from '~/composables/use_pwa'
import { useI18n } from '~/composables/use_i18n'

const { editorReady } = usePwa()
const { t } = useI18n()

onMounted(() => {
  if (editorReady.value === undefined) return
  void prepareOfflineEditor(editorReady.value !== false)
})
</script>

<template>
  <small role="status">
    <template v-if="editorReady === undefined">{{ t('app.pwa.offlinePreparing') }}</template>
    <template v-else-if="editorReady === 'waiting'">{{ t('app.pwa.offlineWaiting') }}</template>
    <template v-else-if="editorReady">{{ t('app.pwa.offlineReady') }}</template>
    <template v-else>{{ t('app.pwa.offlineUnavailable') }}</template>
  </small>
</template>

<style scoped>
small {
  display: block;
  max-width: 16rem;
  padding: 8px 10px;
  border-top: 1px solid var(--mc-line);
  color: var(--mc-muted);
  font-size: 13px;
}
</style>
