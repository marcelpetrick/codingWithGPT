<script setup lang="ts">
import { computed, watch } from 'vue'
import LocalizedLink from '~/components/localized_link.vue'
import Icon from '~/components/ui/icon.vue'
import { usePwa } from '~/composables/use_pwa'
import { useCloudZine } from '~/composables/use_cloud_zine'
import { useFanzineFile } from '~/composables/use_fanzine_file'
import { useZineAnalytics } from '~/composables/use_zine_analytics'
import { useI18n } from '~/composables/use_i18n'

const props = defineProps<{ cloud: string; tabOnly: boolean; preview: boolean }>()
defineEmits<{ retry: []; fileOnly: []; resolve: [] }>()

const { t } = useI18n()
const { trackZineEvent } = useZineAnalytics()
const { failedPreparation, failedSave, conflictInfo, isCloudDraft, isSaving } = useCloudZine()
const { exportFanzine, isExportingFile } = useFanzineFile()
const { isOffline } = usePwa()
const offline = computed(() => isCloudDraft.value && isOffline.value)
const downloadLabel = computed(() =>
  t(offline.value ? 'reader.actions.downloadFanzine' : 'zines.local.download')
)
const needsAttention = computed(() =>
  Boolean(
    offline.value ||
    failedPreparation.value ||
    failedSave.value ||
    (conflictInfo.value && !isSaving.value)
  )
)

const copyFailed = computed(() => failedSave.value?.asCopy && isCloudDraft.value)
const backupFirst = computed(() => failedSave.value?.quota)

watch(
  () => needsAttention.value && failedSave.value?.canUpgrade && failedSave.value.quota,
  (quota) => {
    if (quota) trackZineEvent('upgrade_prompt_viewed', { source: 'quota', quota })
  },
  { immediate: true, flush: 'post' }
)
</script>

<template>
  <div :class="{ 'cloud-status': cloud || tabOnly || preview, 'needs-attention': needsAttention }">
    <div role="status" aria-atomic="true" class="message">
      <template v-if="preview && !cloud">
        <Icon name="i-lucide-cloud" aria-hidden="true" />
        <span>{{ t('zines.saveStatus.firstEdit') }}</span>
      </template>
      <template v-else-if="cloud || tabOnly">
        <Icon
          :name="
            needsAttention ? 'i-lucide-triangle-alert' : cloud ? 'i-lucide-cloud' : 'i-lucide-save'
          "
          aria-hidden="true"
        />
        <span>
          <strong v-if="cloud">
            {{ t(copyFailed ? 'zines.saveStatus.copy' : 'zines.saveStatus.cloud') }} ·
            <span data-testid="cloud-save-status">{{ cloud }}</span>
            <span v-if="failedSave && isCloudDraft && !failedSave.quota">
              · {{ t('zines.recovery.paused') }}</span
            >
          </strong>
          <span v-if="tabOnly" data-testid="local-save-status">{{ t('zines.local.tab') }}</span>
          <span v-else-if="needsAttention">{{ t('zines.recovery.backup') }}</span>
        </span>
      </template>
    </div>
    <button v-if="preview" type="button" class="file-only" @click="$emit('fileOnly')">
      {{ t('zines.actions.fileOnly') }}
    </button>
    <div v-if="needsAttention" class="actions">
      <button
        type="button"
        :class="backupFirst ? 'ed-btn-primary' : 'ed-btn-outline'"
        :aria-label="downloadLabel"
        :disabled="isExportingFile"
        @click="exportFanzine(cloud ? 'cloud_recovery' : 'local_recovery')"
      >
        <Icon name="i-lucide-file-down" aria-hidden="true" />
        <span v-if="failedSave?.quota" class="short-label">.fanzine</span>
        <span>{{ downloadLabel }}</span>
      </button>
      <LocalizedLink v-if="failedSave?.expired" to="login" target="_blank" rel="noopener">
        {{ t('auth.nav.login') }}
        <Icon name="i-lucide-external-link" aria-hidden="true" />
      </LocalizedLink>
      <template v-if="failedSave?.quota || failedSave?.imageFailure">
        <LocalizedLink to="zines" target="_blank" rel="noopener">
          {{ t('zines.recovery.manage') }}
          <Icon name="i-lucide-external-link" aria-hidden="true" />
        </LocalizedLink>
        <LocalizedLink
          v-if="failedSave.canUpgrade"
          to="pro"
          target="_blank"
          rel="noopener"
          @click="trackZineEvent('upgrade_clicked', { source: 'quota', quota: failedSave?.quota })"
        >
          {{ t('billing.actions.upgradeToPro') }}
          <Icon name="i-lucide-external-link" aria-hidden="true" />
        </LocalizedLink>
      </template>
      <button
        v-if="failedPreparation || failedSave || (offline && !conflictInfo)"
        :disabled="isSaving"
        :class="backupFirst ? 'ed-btn-outline' : 'ed-btn-primary'"
        type="button"
        @click="$emit('retry')"
      >
        {{
          t(
            failedPreparation || offline
              ? 'zines.recovery.retry'
              : copyFailed
                ? 'zines.actions.retryCopy'
                : 'zines.actions.retrySave'
          )
        }}
      </button>
      <button v-if="conflictInfo" class="ed-btn-primary" type="button" @click="$emit('resolve')">
        {{ t('zines.recovery.resolve') }}
      </button>
      <LocalizedLink
        v-if="failedSave"
        to="support"
        :qs="{ topic: 'save', from: 'editor' }"
        target="_blank"
        rel="noopener noreferrer"
      >
        {{ t('zines.recovery.help') }}
        <Icon name="i-lucide-external-link" aria-hidden="true" />
      </LocalizedLink>
    </div>
  </div>
</template>

<style scoped>
.cloud-status,
.message,
.actions,
.actions a {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.cloud-status {
  flex: none;
  flex-wrap: wrap;
  padding: 4px 10px;
  border-bottom: 1px solid var(--mc-line);
  background: var(--mc-surface);
  color: var(--mc-muted);
  font-size: 12px;
}

.file-only {
  background: none;
  border: 0;
  color: var(--mc-ink);
  text-decoration: underline;
  text-underline-offset: 3px;
  font: inherit;
  font-weight: 600;
  min-height: 28px;
}

.message .iconify {
  flex: none;
  width: 15px;
  height: 15px;
}

.needs-attention {
  gap: 6px 16px;
  padding-block: 8px;
  color: var(--mc-ink);
  line-height: 1.4;
}

.needs-attention .message {
  max-width: 32rem;
}

.message strong + span {
  display: block;
}

.needs-attention strong,
.needs-attention .message .iconify {
  color: #b42318;
}

.actions {
  flex-wrap: wrap;
}

.short-label {
  display: none;
}

@media (max-width: 389.98px), (max-height: 480px) {
  .short-label {
    display: inline;
  }

  .short-label + span {
    display: none;
  }
}

@media (max-height: 600px) {
  .needs-attention {
    max-height: 35dvh;
    overflow-y: auto;
  }
}

.actions button {
  padding-inline: 10px;
  font-size: 13px;
}

.actions a {
  min-height: 36px;
  padding-inline: 4px;
  color: inherit;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.actions a .iconify {
  width: 13px;
  height: 13px;
}
</style>
