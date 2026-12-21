<script setup lang="ts">
import { nextTick } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import type { ZineTemplateId } from '~/utils/zine_templates'
import ZineStarterPicker from '~/components/zine/zine_starter_picker.vue'
import Icon from '~/components/ui/icon.vue'
import Modal from '~/components/ui/modal.vue'

// Whole-zine 8-page starter launcher modal opened from the top bar, empty canvas, or inspector.
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
const emit = defineEmits<{ select: [id: ZineTemplateId] }>()

async function handleSelect(templateId: ZineTemplateId) {
  open.value = false
  await nextTick()
  emit('select', templateId)
}
</script>

<template>
  <Modal
    v-model:open="open"
    :title="t('editor.starters.title')"
    :description="t('editor.starters.intro')"
    overlay-class="templates-modal-overlay"
    content-class="templates-modal-content ed-light"
  >
    <div class="templates-modal">
      <header class="modal-head">
        <div class="modal-title-group">
          <h2 class="modal-title">
            {{ t('editor.starters.title') }}
          </h2>
          <p class="modal-intro">
            {{ t('editor.starters.intro') }}
          </p>
        </div>

        <button
          type="button"
          class="close"
          :aria-label="t('editor.ready.close')"
          @click="open = false"
        >
          <Icon name="i-lucide-x" aria-hidden="true" />
        </button>
      </header>

      <div class="modal-body ed-scroll">
        <ZineStarterPicker @select="handleSelect" />
      </div>
    </div>
  </Modal>
</template>

<style scoped>
.templates-modal {
  display: flex;
  flex-direction: column;
  max-height: min(86dvh, 720px);
  color: var(--mc-ink);
  font-family: var(--mc-font-ui);
}

.modal-head {
  display: flex;
  flex: none;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 22px 24px 16px;
  border-bottom: 1px solid var(--mc-line);
}

.modal-title-group {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 4px;
}

.modal-title {
  margin: 0;
  color: var(--mc-ink);
  font-family: var(--mc-font-display);
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.15;
}

.modal-intro {
  margin: 0;
  color: var(--mc-muted);
  font-size: 13.5px;
  line-height: 1.4;
}

.close {
  display: grid;
  flex: none;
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

.modal-body {
  min-height: 0;
  flex: 1;
  padding: 20px 24px 24px;
  overflow-y: auto;
}

@media (max-width: 639.98px) {
  .modal-head {
    padding: 18px 16px 14px;
  }

  .modal-body {
    padding: 16px;
  }
}
</style>

<style>
/* The dialog is teleported to <body>, outside the editor shell and this component's scope. */
.templates-modal-overlay {
  background: rgb(14 31 26 / 76%);
  backdrop-filter: blur(4px);
}

.templates-modal-content {
  width: min(760px, 100vw - 32px);
  max-width: none;
  overflow: hidden;
  border: 1px solid var(--mc-line);
  border-radius: 8px;
  background: var(--mc-bg);
  box-shadow: 0 24px 64px rgb(7 18 15 / 36%);
}
</style>
