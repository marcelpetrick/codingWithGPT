<script setup lang="ts">
import { ref } from 'vue'
import OfflineEditorStatus from '~/components/zine/offline_editor_status.vue'
import LocaleSwitch from '~/components/locale_switch.vue'
import LocalizedLink from '~/components/localized_link.vue'
import Drawer from '~/components/ui/drawer.vue'
import DropdownMenu, { type DropdownItem } from '~/components/ui/dropdown_menu.vue'
import Icon from '~/components/ui/icon.vue'
import { useI18n } from '~/composables/use_i18n'

defineProps<{
  items: DropdownItem[]
  cloudZineId: number | null
  preserveEditor: boolean
  canChangeLanguage: boolean
}>()
const title = defineModel<string>('title', { required: true })
const renaming = defineModel<boolean>('renaming', { required: true })
const draft = defineModel<string>('draft', { required: true })
const trigger = ref<HTMLButtonElement>()
const { t } = useI18n()

function rename(close: () => void) {
  close()
  trigger.value?.focus()
  draft.value = title.value
  renaming.value = true
}

function selectItem(item: DropdownItem, close: () => void) {
  close()
  item.onSelect()
}

function saveName() {
  title.value = draft.value.trim()
  renaming.value = false
}
</script>

<template>
  <DropdownMenu>
    <button
      ref="trigger"
      type="button"
      class="more"
      :aria-label="t('zines.actions.more')"
      data-testid="editor-file-menu"
    >
      <Icon name="i-lucide-more-vertical" aria-hidden="true" />
    </button>
    <template #menu="{ close }">
      <div class="options ed-scroll">
        <button type="button" class="ui-dropdown-item" role="menuitem" @click="rename(close)">
          <Icon name="i-lucide-pencil" class="ui-dropdown-icon" aria-hidden="true" />
          <span class="name">
            {{ t('zines.renameModal.title') }}
            <small>{{ title || t('zines.untitled') }}</small>
          </span>
        </button>
        <button
          v-for="item in items"
          :key="item.label"
          type="button"
          class="ui-dropdown-item"
          role="menuitem"
          @click="selectItem(item, close)"
        >
          <Icon v-if="item.icon" :name="item.icon" class="ui-dropdown-icon" aria-hidden="true" />
          {{ item.label }}
        </button>
        <LocalizedLink
          to="support"
          :qs="{ from: 'editor' }"
          target="_blank"
          rel="noopener noreferrer"
          class="ui-dropdown-item"
          role="menuitem"
          @click="close"
        >
          <Icon name="i-lucide-life-buoy" class="ui-dropdown-icon" aria-hidden="true" />
          <span>{{ t('editor.file.help') }}</span>
          <Icon name="i-lucide-external-link" class="ui-dropdown-external" aria-hidden="true" />
        </LocalizedLink>
        <LocaleSwitch
          variant="menu"
          :zine-id="cloudZineId ?? undefined"
          :preserve-editor="preserveEditor"
          :disabled="!canChangeLanguage"
          @select="close"
        />
        <OfflineEditorStatus />
      </div>
    </template>
  </DropdownMenu>

  <Drawer
    v-model:open="renaming"
    :title="t('zines.renameModal.title')"
    overlay-class="ed-drawer-overlay"
    content-class="ed-drawer ed-light"
  >
    <form @submit.prevent="saveName">
      <label>
        {{ t('zines.renameModal.label') }}
        <input v-model="draft" maxlength="200" :placeholder="t('zines.untitled')" />
      </label>
      <button type="button" class="ed-btn-outline" @click="renaming = false">
        {{ t('zines.actions.cancel') }}
      </button>
      <button type="submit" class="ed-btn-primary">{{ t('zines.actions.saveName') }}</button>
    </form>
  </Drawer>
</template>

<style scoped>
.more {
  display: grid;
  width: 44px;
  height: 44px;
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--mc-ink);
}

.more:hover {
  background: var(--mc-surface);
}

.more .iconify {
  width: 20px;
  height: 20px;
}

.options {
  width: min(270px, 100vw - 32px);
  max-height: calc(100dvh - 82px);
  overflow-y: auto;
  overscroll-behavior: contain;
}

.options :deep(.ui-dropdown-item) {
  min-height: 44px;
}

.options :deep(button:disabled) {
  opacity: 0.5;
  cursor: default;
}

.name {
  min-width: 0;
}

.name small {
  display: block;
  overflow: hidden;
  color: var(--mc-muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}

form {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 12px;
}

label {
  width: 100%;
  font-weight: 600;
}

input {
  width: 100%;
  margin-top: 8px;
  padding: 8px;
  border: 1px solid var(--mc-line);
  border-radius: 4px;
  background: var(--mc-surface);
  color: var(--mc-ink);
  font-size: 16px;
}

form button,
input {
  height: 44px;
}
</style>
