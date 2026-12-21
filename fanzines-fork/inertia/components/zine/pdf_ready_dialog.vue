<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import ExportError from '~/components/zine/export_error.vue'
import FoldGuide from '~/components/zine/fold_guide.vue'
import ZinePageRender from '~/components/zine/zine_page_render.vue'
import { getPdfExportFilename, useZineExport } from '~/composables/use_zine_export'
import { useFanzineFile } from '~/composables/use_fanzine_file'
import { getSocialSlideSize, SOCIAL_CAROUSEL_BACKDROPS } from '~/utils/export_social'
import { toLines } from '~/utils/text_lines'
import Icon from '~/components/ui/icon.vue'
import Modal from '~/components/ui/modal.vue'

// Shown after a successful export: folding instructions for the A4 print sheet,
// a cover preview for the digital PDF, or a framed slide preview for the social carousel ZIP.
const open = defineModel<boolean>('open', { required: true })

const emit = defineEmits<{
  'download-again': []
  'back-to-editor': []
}>()

const { t } = useI18n()
const { isExporting, exportError, lastExportFormat, lastSocialAspect, lastSocialBackdrop } =
  useZineExport()
const { isExportingFile, exportFanzine } = useFanzineFile()

const isPrint = computed(() => lastExportFormat.value === 'print_sheet')
const isSocial = computed(() => lastExportFormat.value === 'social_carousel')
const isDigitalSpreads = computed(() => lastExportFormat.value === 'digital_spreads')
const filename = computed(() => getPdfExportFilename(lastExportFormat.value))
const socialSlideSize = computed(() => getSocialSlideSize(lastSocialAspect.value))
const socialBackdropColor = computed(() => SOCIAL_CAROUSEL_BACKDROPS[lastSocialBackdrop.value])

const showSuccess = computed(() => !exportError.value && !isExporting.value)
const dialogTitle = computed(() => {
  if (isPrint.value) return t('editor.ready.dialogTitle')
  if (isSocial.value) return t('editor.ready.social.dialogTitle')
  return t('editor.ready.digital.dialogTitle')
})
const dialogDescription = computed(() => {
  if (isPrint.value) return t('editor.ready.dialogDescription')
  if (isSocial.value) return t('editor.ready.social.dialogDescription')
  return t('editor.ready.digital.dialogDescription')
})
const stickerText = computed(() => {
  if (isPrint.value) return t('editor.ready.sticker')
  if (isSocial.value) return t('editor.ready.social.sticker')
  return t('editor.ready.digital.sticker')
})
const headingLines = computed(() => {
  if (isPrint.value) return toLines(t('editor.ready.title'))
  if (isSocial.value) return toLines(t('editor.ready.social.title'))
  return toLines(t('editor.ready.digital.title'))
})
const fileIcon = computed(() => (isSocial.value ? 'i-lucide-file-archive' : 'i-lucide-file-text'))
const calloutIcon = computed(() => {
  if (isPrint.value) return 'i-lucide-printer'
  if (isSocial.value) return 'i-lucide-images'
  return isDigitalSpreads.value ? 'i-lucide-book-open' : 'i-lucide-file-text'
})
const calloutTitle = computed(() => {
  if (isPrint.value) return t('editor.ready.printTitle')
  if (isSocial.value) {
    return t('editor.ready.social.calloutTitle', {
      width: socialSlideSize.value.width,
      height: socialSlideSize.value.height,
    })
  }
  return isDigitalSpreads.value
    ? t('editor.ready.digital.spreadsTitle')
    : t('editor.ready.digital.pagesTitle')
})
const calloutText = computed(() => {
  if (isPrint.value) return t('editor.ready.printText')
  if (isSocial.value) return t('editor.ready.social.calloutText')
  return isDigitalSpreads.value
    ? t('editor.ready.digital.spreadsText')
    : t('editor.ready.digital.pagesText')
})
</script>

<template>
  <Modal
    v-model:open="open"
    :title="showSuccess ? dialogTitle : t('editor.ready.downloadAgain')"
    :description="showSuccess ? dialogDescription : undefined"
    overlay-class="pdf-ready-overlay"
    content-class="pdf-ready-content ed-light"
  >
    <div class="ready">
      <div class="preview">
        <FoldGuide v-if="isPrint" class="guide" />
        <div v-else-if="isSocial" class="social-preview">
          <div
            class="social-slide-frame"
            :class="[
              `is-${lastSocialBackdrop}`,
              { 'is-square': lastSocialAspect === '1:1', 'is-story': lastSocialAspect === '9:16' },
            ]"
            :style="{ background: socialBackdropColor }"
          >
            <div class="social-cover-frame">
              <ZinePageRender page-id="front-cover" :width="200" />
            </div>
          </div>
        </div>
        <div v-else class="cover-preview">
          <div class="cover-frame">
            <ZinePageRender page-id="front-cover" :width="240" />
          </div>
        </div>
        <p class="file">
          <Icon :name="fileIcon" aria-hidden="true" />
          {{ filename }}
        </p>
      </div>

      <div class="content">
        <p v-if="showSuccess" class="sticker">
          {{ stickerText }}
        </p>
        <h2 v-if="showSuccess" class="title">
          <span v-for="line in headingLines" :key="line">{{ line }}</span>
        </h2>

        <div class="callout">
          <Icon :name="calloutIcon" aria-hidden="true" />
          <div>
            <p class="callout-title">
              {{ calloutTitle }}
            </p>
            <p class="callout-text">
              {{ calloutText }}
            </p>
          </div>
        </div>

        <ol v-if="isPrint" class="steps">
          <li>{{ t('editor.ready.stepFold') }}</li>
          <li>{{ t('editor.ready.stepOpen') }}</li>
        </ol>

        <ExportError v-if="exportError" :message="exportError" />

        <div class="buttons">
          <button
            type="button"
            class="ed-btn-primary is-tall"
            :aria-disabled="isExporting"
            :aria-busy="isExporting"
            @click="emit('download-again')"
          >
            {{ t(exportError ? 'editor.export.retry' : 'editor.ready.downloadAgain') }}
            <Icon
              :name="isExporting ? 'i-lucide-loader-circle' : 'i-lucide-download'"
              :class="{ 'ed-spinning': isExporting }"
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            class="ed-btn-line save-copy-btn"
            :disabled="isExportingFile"
            @click="exportFanzine('ready_dialog')"
          >
            <Icon
              :name="isExportingFile ? 'i-lucide-loader-circle' : 'i-lucide-save'"
              :class="{ 'ed-spinning': isExportingFile }"
              aria-hidden="true"
            />
            {{ t('editor.file.saveEditable') }}
          </button>
        </div>

        <button type="button" class="back" @click="emit('back-to-editor')">
          <Icon name="i-lucide-arrow-left" aria-hidden="true" />
          {{ t('editor.ready.back') }}
        </button>
      </div>

      <button
        type="button"
        class="close"
        :aria-label="t('editor.ready.close')"
        @click="open = false"
      >
        <Icon name="i-lucide-x" aria-hidden="true" />
      </button>
    </div>
  </Modal>
</template>

<style scoped>
.ready {
  position: relative;
  display: grid;
  grid-template-columns: 400px minmax(0, 1fr);
  min-height: 540px;
  color: var(--mc-ink);
  font-family: var(--mc-font-ui);
}

.preview {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 18px;
  padding: 28px 24px;
  background-color: var(--mc-mat);
  background-image:
    linear-gradient(to right, rgb(78 127 112 / 18%) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(78 127 112 / 18%) 1px, transparent 1px);
  background-size: 36px 36px;
  color: var(--mc-mat-text);
}

.guide {
  width: 100%;
  max-width: 352px;
  padding: 12px;
  border: 1px solid var(--mc-mat-line);
  border-radius: 6px;
  background: #ffffff;
  box-shadow: 0 16px 36px rgb(7 18 15 / 34%);
}

.cover-preview,
.social-preview {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: center;
  padding: 8px;
}

.social-slide-frame {
  display: flex;
  width: min(260px, 100%);
  aspect-ratio: 4 / 5;
  align-items: center;
  justify-content: center;
  padding: 9%;
  border: 1px solid var(--mc-mat-line);
  border-radius: 6px;
  box-shadow: 0 18px 40px rgb(7 18 15 / 36%);
}

.social-slide-frame.is-square {
  aspect-ratio: 1 / 1;
}

.social-slide-frame.is-story {
  width: min(200px, 100%);
  aspect-ratio: 9 / 16;
}

.social-cover-frame {
  position: relative;
  height: 100%;
  aspect-ratio: 148.5 / 210;
  overflow: hidden;
  background: #ffffff;
  box-shadow: 0 12px 26px rgb(11 10 9 / 28%);
}

.social-slide-frame.is-story .social-cover-frame {
  width: 100%;
  height: auto;
}

.social-slide-frame.is-studio .social-cover-frame {
  box-shadow:
    0 14px 32px rgb(0 0 0 / 60%),
    0 0 0 1px rgb(255 255 255 / 12%);
}

.social-slide-frame.is-white .social-cover-frame {
  box-shadow:
    0 10px 24px rgb(11 10 9 / 18%),
    0 0 0 1px rgb(11 10 9 / 10%);
}

.social-cover-frame::before {
  position: absolute;
  inset: 0 auto 0 0;
  z-index: 1;
  width: 8px;
  background: linear-gradient(to right, rgb(11 10 9 / 18%), transparent);
  content: '';
  pointer-events: none;
}

.cover-frame {
  position: relative;
  width: min(230px, 100%);
  aspect-ratio: 148.5 / 210;
  overflow: hidden;
  border-radius: 2px;
  background: #ffffff;
  box-shadow: 0 18px 40px rgb(7 18 15 / 40%);
}

.cover-frame::before {
  position: absolute;
  inset: 0 auto 0 0;
  z-index: 1;
  width: 10px;
  background: linear-gradient(to right, rgb(11 10 9 / 18%), transparent);
  content: '';
  pointer-events: none;
}

.file {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 6px 12px;
  border: 1px solid var(--mc-mat-line);
  border-radius: 4px;
  background: var(--mc-mat-deep);
  color: var(--mc-mat-text);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  line-height: 15px;
}

.file .iconify {
  width: 14px;
  height: 14px;
  color: var(--mc-accent-on-mat);
}

.content {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 18px;
  padding: 36px;
  background: var(--mc-bg);
}

.sticker {
  display: inline-flex;
  align-items: center;
  margin: 0;
  padding: 4px 10px;
  border: 1px solid var(--mc-line);
  border-radius: 4px;
  background: var(--mc-surface);
  color: var(--mc-mat);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
}

.title {
  margin: 0;
  color: var(--mc-ink);
  font-family: var(--mc-font-display);
  font-size: 36px;
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.05;
}

.title span {
  display: block;
}

.callout {
  display: flex;
  align-self: stretch;
  gap: 12px;
  padding: 14px;
  border: 1px solid rgb(232 97 47 / 48%);
  border-radius: 6px;
  background: #fff6f2;
  color: var(--mc-ink);
}

.callout .iconify {
  flex: none;
  width: 20px;
  height: 20px;
  color: var(--mc-accent);
}

.callout-title {
  margin: 0 0 3px;
  font-size: 14.5px;
  font-weight: 700;
  line-height: 19px;
}

.callout-text {
  margin: 0;
  color: var(--mc-muted);
  font-size: 13px;
  line-height: 1.45;
}

.steps {
  display: flex;
  align-self: stretch;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  color: var(--mc-ink);
  counter-reset: fold;
  font-size: 14px;
  line-height: 1.45;
  list-style: none;
}

.steps li {
  display: flex;
  align-items: center;
  gap: 12px;
  counter-increment: fold;
}

.steps li::before {
  display: grid;
  flex: none;
  width: 24px;
  height: 24px;
  place-items: center;
  border-radius: 50%;
  background: var(--mc-ink);
  color: var(--mc-bg);
  content: counter(fold);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
}

.buttons {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding-top: 6px;
}

.save-copy-btn {
  height: 42px;
  padding: 0 16px;
  font-size: 13.5px;
}

.back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--mc-muted);
  font-size: 13.5px;
  font-weight: 600;
  line-height: 18px;
  text-underline-offset: 4px;
}

.back:hover {
  color: var(--mc-ink);
  text-decoration: underline;
}

.back .iconify {
  width: 15px;
  height: 15px;
}

.close {
  position: absolute;
  top: 14px;
  right: 14px;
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

@media (max-width: 1023.98px) {
  .ready {
    grid-template-columns: minmax(0, 1fr);
    min-height: 0;
  }

  .preview {
    padding: 24px 48px 20px;
  }

  .guide {
    max-width: 260px;
  }

  .cover-frame {
    width: min(176px, 100%);
  }

  .social-slide-frame {
    width: min(216px, 100%);
  }

  .content {
    gap: 14px;
    padding: 22px;
  }

  .title {
    font-size: 28px;
  }

  .close {
    --ed-focus: var(--mc-mat-text);
    color: var(--mc-mat-text);
  }

  .close:hover {
    background: rgb(234 241 237 / 14%);
    color: #ffffff;
  }
}
</style>

<style>
/* The dialog is teleported to <body>, outside the editor shell and this component's scope. */
.pdf-ready-overlay {
  background: rgb(14 31 26 / 76%);
  backdrop-filter: blur(4px);
}

.pdf-ready-content {
  width: min(880px, 100vw - 32px);
  max-width: none;
  max-height: calc(100dvh - 32px);
  overflow-y: auto;
  border: 1px solid var(--mc-line);
  border-radius: 8px;
  background: var(--mc-bg);
  box-shadow: 0 24px 64px rgb(7 18 15 / 38%);
}
</style>
