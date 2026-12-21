<script setup lang="ts">
import { useI18n } from '~/composables/use_i18n'
import type { ShapeKind } from '~/types/zine'
import { useZineStore } from '~/composables/use_zine_store'
import { canFitToPage, useZineElementActions } from '~/composables/use_zine_element_actions'
import { useZineEditorView } from '~/composables/use_zine_editor_view'
import { useSelectedElementSummary } from '~/composables/use_selected_element_summary'
import AddShapeMenu from '~/components/zine/add_shape_menu.vue'
import Icon from '~/components/ui/icon.vue'

// The mobile context bar: the selection's actions, or the ways to add something when
// nothing is selected. "Layouts" opens the drawer, where the catalog shows while
// nothing is selected.
defineProps<{ hidePhoto: boolean }>()
const emit = defineEmits<{
  'add-text': []
  'edit-text': [id: string]
  'finish-text': []
  'add-image': []
  'add-shape': [kind: ShapeKind]
  'open-settings': []
  'open-layouts': []
}>()

const { t } = useI18n()
const { selectedElement } = useZineStore()
const { isEditingText } = useZineEditorView()
const { coverPage, containPage, removeSelected } = useZineElementActions()
const { title, sizeLabel } = useSelectedElementSummary({ fallbackToPage: true })
</script>

<template>
  <div class="bar ed-light">
    <div class="info">
      <p class="info-title">
        {{ title }}
      </p>
      <p class="info-size">
        {{ sizeLabel }}
      </p>
    </div>

    <div v-if="selectedElement" class="actions">
      <template v-if="selectedElement.type === 'text'">
        <button
          v-if="isEditingText"
          type="button"
          class="action"
          data-text-edit-keep-open="finish"
          @click="emit('finish-text')"
        >
          <Icon name="i-lucide-check" aria-hidden="true" />
          {{ t('editor.actions.done') }}
        </button>
        <button v-else type="button" class="action" @click="emit('edit-text', selectedElement.id)">
          <Icon name="i-lucide-pencil" aria-hidden="true" />
          {{ t('editor.actions.edit') }}
        </button>
      </template>
      <template v-else-if="canFitToPage(selectedElement)">
        <button type="button" class="action" @click="coverPage">
          <Icon name="i-lucide-expand" aria-hidden="true" />
          {{ t('editor.actions.fill') }}
        </button>
        <button type="button" class="action" @click="containPage">
          <Icon name="i-lucide-scan" aria-hidden="true" />
          {{ t('editor.actions.fit') }}
        </button>
      </template>
      <!-- WebKit sends mousedown after touch pointerup. Let the drawer take
           focus directly so the textarea doesn't blur to the page first. -->
      <button
        type="button"
        class="action"
        data-text-edit-keep-open
        @mousedown="isEditingText && $event.preventDefault()"
        @click="emit('open-settings')"
      >
        <Icon name="i-lucide-sliders-horizontal" aria-hidden="true" />
        {{ t('editor.actions.settings') }}
      </button>
      <button type="button" class="action is-danger" @click="removeSelected('mobile_bar')">
        <Icon name="i-lucide-trash-2" aria-hidden="true" />
        {{ t('editor.actions.deleteShort') }}
      </button>
    </div>

    <div v-else class="actions">
      <button type="button" class="action" @click="emit('add-text')">
        <Icon name="i-lucide-type" aria-hidden="true" />
        {{ t('editor.actions.addText') }}
      </button>
      <button v-if="!hidePhoto" type="button" class="action" @click="emit('add-image')">
        <Icon name="i-lucide-image-plus" aria-hidden="true" />
        {{ t('editor.actions.addPhoto') }}
      </button>
      <AddShapeMenu side="top" class="action-menu" @add="emit('add-shape', $event)">
        <button type="button" class="action">
          <Icon name="i-lucide-shapes" aria-hidden="true" />
          {{ t('editor.actions.addShape') }}
        </button>
      </AddShapeMenu>
      <button type="button" class="action" @click="emit('open-layouts')">
        <Icon name="i-lucide-layout-grid" aria-hidden="true" />
        {{ t('editor.actions.layouts') }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.bar {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 6px;
  padding: 10px 8px 8px;
  border-top: 1px solid var(--mc-line);
}

.info {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 8px;
}

.info-title {
  margin: 0;
  color: var(--mc-ink);
  font-family: var(--mc-font-display);
  font-size: 14px;
  font-weight: 700;
  letter-spacing: -0.01em;
  line-height: 20px;
}

.info-size {
  margin: 0;
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 11.5px;
  line-height: 14px;
}

.actions {
  display: flex;
}

.action-menu {
  flex: 1 1 0;
  min-width: 0;
}

.action-menu :deep(.ui-dropdown-trigger) {
  width: 100%;
}

.action {
  display: flex;
  min-width: 0;
  flex: 1 1 0;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  padding: 8px 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--mc-ink);
  font-size: 13px;
  font-weight: 600;
  line-height: 16px;
  white-space: normal;
  transition: background 140ms ease;
}

.action:active {
  background: var(--mc-surface);
}

.action .iconify {
  width: 19px;
  height: 19px;
}

.action.is-danger {
  color: var(--mc-accent-hover);
}

@media (max-height: 540px) and (orientation: portrait) {
  .info {
    display: none;
  }
}

@media (min-width: 480px) and (max-height: 560px) and (orientation: landscape) {
  .bar {
    justify-content: safe center;
    overflow-y: auto;
    border-top: 0;
  }

  .actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .action:last-child:nth-child(3) {
    grid-column: span 2;
  }

  .action {
    width: 100%;
    min-height: 44px;
    flex-direction: row;
    justify-content: center;
  }
}
</style>
