<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import { usePwa } from '~/composables/use_pwa'
import Icon from '~/components/ui/icon.vue'
import Modal from '~/components/ui/modal.vue'

const { t } = useI18n()
const { isInstallGuideOpen, safariInstallTarget } = usePwa()

const isMac = computed(() => safariInstallTarget.value === 'macos')
const badge = computed(() => t(isMac.value ? 'app.pwa.macBadge' : 'app.pwa.iosBadge'))
const title = computed(() => t(isMac.value ? 'app.pwa.macTitle' : 'app.pwa.iosTitle'))
const intro = computed(() => t(isMac.value ? 'app.pwa.macIntro' : 'app.pwa.iosIntro'))
const stepShare = computed(() => t(isMac.value ? 'app.pwa.macStepShare' : 'app.pwa.iosStepShare'))
const stepAdd = computed(() => t(isMac.value ? 'app.pwa.macStepAdd' : 'app.pwa.iosStepAdd'))

function close() {
  isInstallGuideOpen.value = false
}
</script>

<template>
  <Modal
    v-model:open="isInstallGuideOpen"
    :title="title"
    :description="intro"
    overlay-class="pwa-install-overlay"
    content-class="pwa-install-content"
  >
    <div class="guide">
      <p class="badge">
        <Icon name="i-lucide-download" aria-hidden="true" />
        {{ badge }}
      </p>

      <h2 class="title">
        {{ title }}
      </h2>

      <p class="body">
        {{ intro }}
      </p>

      <ol class="steps">
        <li class="step">
          <span class="step-icon" aria-hidden="true">
            <Icon name="i-lucide-share" />
          </span>
          <span>{{ stepShare }}</span>
        </li>
        <li class="step">
          <span class="step-icon" aria-hidden="true">
            <Icon name="i-lucide-square-plus" />
          </span>
          <span>{{ stepAdd }}</span>
        </li>
      </ol>

      <div class="actions">
        <button type="button" class="pwa-done-btn" @click="close">
          {{ t('app.pwa.iosClose') }}
        </button>
      </div>

      <button type="button" class="close" :aria-label="t('editor.ready.close')" @click="close">
        <Icon name="i-lucide-x" aria-hidden="true" />
      </button>
    </div>
  </Modal>
</template>

<style scoped>
.guide {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
  padding: 28px 28px 24px;
  color: var(--mc-ink);
  font-family: var(--mc-font-ui);
}

.badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  max-width: calc(100% - 32px);
  padding: 5px 10px;
  border-radius: 4px;
  background: var(--mc-mat);
  color: var(--mc-mat-text);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  line-height: 1.2;
}

.badge .iconify {
  width: 14px;
  height: 14px;
  color: var(--mc-accent-on-mat);
}

.title {
  margin: 0;
  font-family: var(--mc-font-display);
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.1;
}

.body {
  margin: 0;
  color: var(--mc-muted);
  font-size: 14px;
  line-height: 1.5;
  text-wrap: pretty;
}

.steps {
  display: flex;
  width: 100%;
  flex-direction: column;
  gap: 10px;
}

.step {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid var(--mc-line);
  border-radius: 4px;
  background: var(--mc-surface);
  color: var(--mc-ink);
  font-size: 14px;
  line-height: 1.4;
}

.step-icon {
  display: grid;
  flex: none;
  width: 30px;
  height: 30px;
  place-items: center;
  border-radius: 4px;
  background: var(--mc-mat);
  color: var(--mc-mat-text);
}

.step-icon .iconify {
  width: 16px;
  height: 16px;
}

.actions {
  display: flex;
  width: 100%;
  justify-content: flex-end;
  margin-top: 4px;
}

.pwa-done-btn {
  min-height: var(--mc-control-target);
  padding: 11px 18px;
  border: 0;
  border-radius: 4px;
  background: var(--mc-accent);
  color: var(--mc-ink);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: background 150ms ease;
}

.pwa-done-btn:hover {
  background: var(--mc-accent-on-mat);
}

.close {
  position: absolute;
  top: 8px;
  right: 8px;
  display: grid;
  width: var(--mc-control-target);
  height: var(--mc-control-target);
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--mc-muted);
  cursor: pointer;
}

.close:hover {
  background: var(--mc-surface);
  color: var(--mc-ink);
}

.close .iconify {
  width: 18px;
  height: 18px;
}
</style>

<style>
/* The dialog is teleported to <body>, outside this component's scope. */
.pwa-install-overlay {
  background: rgb(21 23 22 / 60%);
  backdrop-filter: blur(4px);
}

.pwa-install-content {
  width: min(440px, 100vw - 32px);
  max-height: calc(100dvh - 32px);
  overflow-y: auto;
  border: 1px solid var(--mc-line);
  border-radius: 8px;
  background: var(--mc-bg);
  color: var(--mc-ink);
  box-shadow: 0 24px 48px rgb(21 23 22 / 24%);
}

.pwa-install-content :focus-visible {
  outline: 2px solid var(--mc-ink);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  .pwa-install-content * {
    transition-duration: 0ms !important;
  }
}
</style>
