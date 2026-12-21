<script setup lang="ts">
import { ref, watch } from 'vue'
import type { FileDownloadResult } from '~/composables/use_fanzine_file'
import { useI18n } from '~/composables/use_i18n'
import Icon from '~/components/ui/icon.vue'
import Modal from '~/components/ui/modal.vue'

// Confirm a replacement or a blank export before proceeding.
const open = defineModel<boolean>('open', { required: true })

const props = withDefaults(
  defineProps<{
    badge: string
    title: string
    body: string
    cancelLabel: string
    confirmLabel: string
    confirmDisabled?: boolean
    retryLabel?: string
    previewUrl?: string | null
    previewAlt?: string
    backup?: () => Promise<FileDownloadResult>
    downloadState?: 'current' | 'outdated'
    busy?: boolean
    waitingForSave?: boolean
    destructive?: boolean
  }>(),
  {
    previewUrl: null,
    confirmDisabled: false,
    retryLabel: undefined,
    previewAlt: '',
    backup: undefined,
    downloadState: undefined,
    busy: false,
    waitingForSave: false,
    destructive: false,
  }
)

const emit = defineEmits<{
  cancel: []
  confirm: []
  retry: []
}>()

const { t } = useI18n()

const backupResult = ref<FileDownloadResult>()
watch(open, () => {
  backupResult.value = undefined
})

async function downloadBackup() {
  if (!props.backup || props.busy) return
  backupResult.value = undefined
  backupResult.value = await props.backup()
}

function cancel() {
  if (props.busy) return
  emit('cancel')
}
</script>

<template>
  <Modal
    :open="open"
    :title="props.title"
    :description="props.body"
    overlay-class="replace-confirm-overlay"
    content-class="replace-confirm-content ed-light"
    @update:open="!$event && cancel()"
  >
    <div class="confirm">
      <div class="confirm-head" :class="{ 'has-preview': Boolean(props.previewUrl) }">
        <div v-if="props.previewUrl" class="preview-frame">
          <img
            :src="props.previewUrl"
            :alt="props.previewAlt || props.title"
            class="preview-img"
            data-testid="confirm-cover-preview"
          />
        </div>

        <div class="confirm-copy">
          <p class="badge">
            <Icon name="i-lucide-triangle-alert" aria-hidden="true" />
            {{ props.badge }}
          </p>

          <h2 class="title">
            {{ props.title }}
          </h2>

          <p class="body" aria-live="polite">
            {{ props.body }}
          </p>
          <p v-if="props.downloadState === 'outdated'" class="body">
            {{ t('editor.file.leave.outdated') }}
          </p>
          <p v-else-if="props.downloadState === 'current'" class="body">
            {{ t('zines.local.checkDownload') }}
          </p>
        </div>
      </div>

      <div class="actions" :class="{ 'has-backup': props.backup }">
        <!-- Keep the download button in the tab order while the archive is being built. -->
        <button
          v-if="props.backup"
          type="button"
          :class="
            props.downloadState === 'current' ? 'ed-btn-line backup' : 'ed-btn-primary backup'
          "
          :aria-busy="props.busy"
          :aria-disabled="props.busy"
          @click="downloadBackup"
        >
          <Icon
            :name="props.busy ? 'i-lucide-loader-circle' : 'i-lucide-download'"
            :class="{ 'ed-spinning': props.busy }"
            aria-hidden="true"
          />
          {{
            t(
              props.downloadState === 'current' ? 'editor.file.leave.again' : 'zines.local.download'
            )
          }}
        </button>
        <p
          v-if="props.backup"
          role="status"
          class="backup-status body"
          :class="{
            'sr-only': backupResult === undefined,
            'is-error': Boolean(backupResult?.error),
          }"
        >
          <template v-if="backupResult !== undefined">
            <template v-if="backupResult.error"
              >{{ t('zines.local.backupFailed') }} {{ backupResult.error }}</template
            >
            <template v-else
              >{{ t('editor.file.exportSuccess') }} {{ backupResult.warning }}</template
            >
          </template>
        </p>
        <button
          v-if="props.downloadState === 'current'"
          type="button"
          class="ed-btn-primary backup"
          :disabled="props.busy || props.waitingForSave"
          @click="emit('confirm')"
        >
          {{ t('editor.file.leave.confirm') }}
        </button>
        <button type="button" class="ed-btn-line" :disabled="props.busy" @click="cancel">
          {{ props.cancelLabel }}
        </button>
        <button
          v-if="props.retryLabel"
          type="button"
          class="ed-btn-line"
          :disabled="props.busy"
          @click="emit('retry')"
        >
          {{ props.retryLabel }}
        </button>
        <button
          type="button"
          :class="props.destructive ? 'ed-btn-line is-danger' : 'ed-btn-primary'"
          :disabled="props.busy || props.waitingForSave || props.confirmDisabled"
          @click="emit('confirm')"
        >
          {{ props.waitingForSave ? t('zines.saveStatus.saving') : props.confirmLabel }}
        </button>
      </div>

      <button
        type="button"
        class="close"
        :disabled="props.busy"
        :aria-label="t('editor.ready.close')"
        @click="cancel"
      >
        <Icon name="i-lucide-x" aria-hidden="true" />
      </button>
    </div>
  </Modal>
</template>

<style scoped>
.confirm {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 14px;
  padding: 28px 28px 24px;
  color: var(--mc-ink);
  font-family: var(--mc-font-ui);
}

.confirm-head {
  display: flex;
  width: 100%;
  flex-direction: column;
  align-items: flex-start;
  gap: 14px;
}

.confirm-head.has-preview {
  flex-direction: row;
  align-items: flex-start;
  gap: 18px;
}

.confirm-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
}

.preview-frame {
  position: relative;
  flex: none;
  width: 84px;
  aspect-ratio: 148.5 / 210;
  overflow: hidden;
  border: 1px solid var(--mc-line);
  border-radius: 3px;
  background: #ffffff;
  box-shadow: 0 8px 20px rgb(7 18 15 / 16%);
}

.preview-frame::before {
  position: absolute;
  inset: 0 auto 0 0;
  z-index: 1;
  width: 6px;
  background: linear-gradient(to right, rgb(11 10 9 / 16%), transparent);
  content: '';
  pointer-events: none;
}

.preview-img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

@media (max-width: 479.98px) {
  .confirm-head.has-preview {
    flex-direction: column;
  }

  .preview-frame {
    width: 72px;
  }
}

.badge {
  display: inline-flex;
  max-width: calc(100% - 20px);
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 4px 10px;
  border: 1px solid rgb(232 97 47 / 35%);
  border-radius: 4px;
  background: #fff6f2;
  color: var(--ed-accent-text);
  font-family: var(--mc-font-mono);
  font-size: 11.5px;
  font-weight: 500;
  line-height: 15px;
}

.badge .iconify {
  width: 14px;
  height: 14px;
}

.title {
  overflow-wrap: anywhere;
  margin: 0;
  padding-right: 32px;
  color: var(--mc-ink);
  font-family: var(--mc-font-display);
  font-size: 24px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.15;
}

.body {
  margin: 0;
  overflow-wrap: anywhere;
  color: var(--mc-muted);
  font-size: 14px;
  line-height: 1.5;
}

.actions {
  display: flex;
  width: 100%;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 8px;
}

.actions .ed-btn-primary {
  max-width: 100%;
  height: auto;
  min-height: 36px;
  white-space: normal;
  text-wrap: balance;
}

.actions .ed-btn-line {
  height: 36px;
  padding: 0 14px;
  font-size: 13.5px;
}

.actions.has-backup {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.actions.has-backup button {
  height: auto;
  min-height: var(--mc-control-target);
  padding-block: 8px;
  line-height: 1.25;
  text-wrap: balance;
}

.has-backup .backup,
.backup-status {
  grid-column: 1 / -1;
}

.has-backup .backup:hover {
  background: var(--mc-mat);
  color: var(--mc-bg);
}

.backup-status.is-error,
.actions .is-danger {
  max-width: 100%;
  height: auto;
  min-height: 36px;
  white-space: normal;
  color: #b42318;
}

.actions .is-danger:hover:not(:disabled) {
  border-color: #b42318;
  background: #b42318;
  color: white;
}

.has-backup button:disabled,
.has-backup button[aria-disabled='true'] {
  cursor: wait;
  opacity: 0.6;
}

@media (max-width: 479.98px) {
  .actions.has-backup {
    grid-template-columns: minmax(0, 1fr);
  }
}

.close {
  position: absolute;
  top: 12px;
  right: 12px;
  display: grid;
  width: 34px;
  height: 34px;
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--mc-muted);
  transition:
    background 160ms ease,
    color 160ms ease;
}

.close:hover {
  background: var(--mc-surface);
  color: var(--mc-ink);
}

.close .iconify {
  width: 17px;
  height: 17px;
}
</style>

<style>
/* The dialog is teleported to <body>, outside the editor shell and this component's scope. */
.replace-confirm-overlay {
  background: rgb(14 31 26 / 76%);
  backdrop-filter: blur(4px);
}

.replace-confirm-content {
  width: min(460px, 100vw - 32px);
  max-width: none;
  max-height: calc(100dvh - 32px);
  overflow: auto;
  border: 1px solid var(--mc-line);
  border-radius: 8px;
  background: var(--mc-bg);
  box-shadow: 0 24px 64px rgb(7 18 15 / 36%);
}
</style>
