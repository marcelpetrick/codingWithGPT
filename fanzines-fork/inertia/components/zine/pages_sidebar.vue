<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import type { PageId } from '~/types/zine'
import { IMPOSITION_SLOTS } from '~/utils/zine_layout'
import { useZineStore } from '~/composables/use_zine_store'
import { useZineEditorView } from '~/composables/use_zine_editor_view'
import { usePageSpreadNavigator } from '~/composables/use_page_spread_navigator'
import { useZinePageLabels } from '~/composables/use_zine_page_labels'
import PageMini from '~/components/zine/page_mini.vue'
import SheetPreview from '~/components/zine/sheet_preview.vue'
import Icon from '~/components/ui/icon.vue'

type SpreadDotStatus = 'active-empty' | 'active-filled' | 'filled' | 'empty'

const THUMB_WIDTH = 74

const SHEET_POSITION_KEYS = [
  ['topLeft', 'topCenterLeft', 'topCenterRight', 'topRight'],
  ['bottomLeft', 'bottomCenterLeft', 'bottomCenterRight', 'bottomRight'],
] as const

const { t } = useI18n()
const { state } = useZineStore()
const { pageLabel, spreadLabels } = useZinePageLabels()
const { mode, sidebarView, filledPageIds } = useZineEditorView()
const {
  spreadPageGroups,
  isActive,
  isDropTarget,
  choosePage,
  onTileDragOver,
  onTileDragLeave,
  onTileDrop,
} = usePageSpreadNavigator(false)

function spreadStatus(pageIds: readonly PageId[]): SpreadDotStatus {
  const active = pageIds.some(isActive)
  const filled = pageIds.some((id) => filledPageIds.value.includes(id))

  if (active) return filled ? 'active-filled' : 'active-empty'
  return filled ? 'filled' : 'empty'
}

const readingSpreads = computed(() =>
  spreadPageGroups.value.map((pageIds) => ({
    key: pageIds.join('-'),
    pageIds,
    label: spreadLabels(pageIds).shortLabel,
    isActive: pageIds.some(isActive),
    isTarget: pageIds.some(isDropTarget),
    status: spreadStatus(pageIds),
  }))
)

const activeSheetPosition = computed(() => {
  const slot = IMPOSITION_SLOTS[state.value.selectedPageId]
  const positionKey = SHEET_POSITION_KEYS[slot.row]?.[slot.col] ?? 'bottomCenterLeft'
  return t(`editor.sidebar.sheetPosition.${positionKey}`)
})

function leaveReview() {
  if (mode.value === 'review') mode.value = 'design'
}
</script>

<template>
  <aside class="sidebar ed-scroll" :aria-label="t('editor.sidebar.label')">
    <h2 class="head ed-display">
      {{ t('editor.sidebar.title') }}
    </h2>

    <div class="ed-segment" role="group" :aria-label="t('editor.sidebar.orderLabel')">
      <button
        type="button"
        class="ed-segment-item"
        :class="{ 'is-active': sidebarView === 'reading' }"
        :aria-pressed="sidebarView === 'reading'"
        @click="sidebarView = 'reading'"
      >
        {{ t('editor.sidebar.reading') }}
      </button>
      <button
        type="button"
        class="ed-segment-item"
        :class="{ 'is-active': sidebarView === 'sheet' }"
        :aria-pressed="sidebarView === 'sheet'"
        @click="sidebarView = 'sheet'"
      >
        {{ t('editor.sidebar.sheet') }}
      </button>
    </div>

    <div v-if="sidebarView === 'reading'" class="spreads">
      <div
        v-for="spread in readingSpreads"
        :key="spread.key"
        class="spread"
        :class="{ 'is-active': spread.isActive, 'is-target': spread.isTarget }"
        :data-testid="`spread-card-${spread.key}`"
      >
        <div class="spread-pages">
          <button
            v-for="pageId in spread.pageIds"
            :key="pageId"
            type="button"
            class="thumb"
            :aria-label="pageLabel(pageId)"
            :aria-current="isActive(pageId) ? 'page' : undefined"
            :data-testid="`page-tile-${pageId}`"
            @click="choosePage(pageId)"
            @dragover="onTileDragOver($event, pageId)"
            @dragleave="onTileDragLeave($event, pageId)"
            @drop="onTileDrop($event, pageId)"
          >
            <span class="thumb-page">
              <PageMini
                :page-id="pageId"
                :width="THUMB_WIDTH"
                :active="isActive(pageId)"
                :drop-target="isDropTarget(pageId)"
                captions
              />
            </span>
          </button>
        </div>

        <p class="spread-caption">
          <span
            class="spread-dot"
            :class="`is-${spread.status}`"
            :data-status="spread.status"
            aria-hidden="true"
          />
          <span class="spread-label">{{ spread.label }}</span>
        </p>
      </div>
    </div>

    <div v-else class="sheet">
      <SheetPreview @select="leaveReview" />

      <div class="sheet-note" data-testid="sheet-rotation-note">
        <p class="sheet-note-title">
          <Icon name="i-lucide-rotate-ccw" class="sheet-note-icon" aria-hidden="true" />
          {{ t('editor.sidebar.sheetNoteTitle') }}
        </p>
        <p class="sheet-note-body">
          {{ t('editor.sidebar.sheetNoteBody') }}
        </p>
      </div>

      <div v-if="mode === 'design'" class="sheet-position" data-testid="sheet-active-position">
        <p class="sheet-position-page">
          {{ t('editor.sidebar.editingPage', { page: pageLabel(state.selectedPageId) }) }}
        </p>
        <p class="sheet-position-slot">
          {{ activeSheetPosition }}
        </p>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.sidebar {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-height: 0;
  padding: 18px 16px;
  overflow-y: auto;
  border-right: 1px solid var(--mc-line);
  background: var(--mc-bg);
}

.head {
  flex: none;
  color: var(--mc-ink);
}

.ed-segment {
  flex: none;
}

.spreads {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.spread {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 5px 6px;
  border-radius: 6px;
  transition: background 160ms ease;
}

.spread.is-active {
  background: var(--mc-surface);
}

.spread-pages {
  display: inline-flex;
  align-items: stretch;
  gap: 2px;
  padding: 1px;
  border-radius: 3px;
}

.thumb {
  display: block;
  width: 74px;
  padding: 0;
  border: 0;
  background: transparent;
}

.thumb-page {
  display: block;
  width: 74px;
  height: 105px;
}

.spread-caption {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin: 0;
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 11px;
  font-weight: 500;
  line-height: 14px;
}

.spread.is-active .spread-caption {
  color: var(--mc-ink);
  font-weight: 600;
}

.spread.is-target .spread-caption {
  color: var(--mc-accent);
  font-weight: 600;
}

.spread-dot {
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.spread-dot.is-active-empty {
  border: 1.5px solid var(--mc-accent);
  background: transparent;
}

.spread-dot.is-active-filled {
  background: var(--mc-accent);
}

.spread-dot.is-filled {
  background: #2f855a;
}

.spread-dot.is-empty {
  border: 1.5px solid #c4c7c3;
  background: transparent;
}

.sheet {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 2px 0;
}

.sheet-note {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 11px 12px;
  border: 1px solid var(--mc-line);
  border-radius: 6px;
  background: var(--mc-surface);
}

.sheet-note-title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  color: var(--mc-ink);
  font-size: 12px;
  font-weight: 700;
  line-height: 16px;
}

.sheet-note-icon {
  flex: none;
  width: 14px;
  height: 14px;
  color: var(--mc-accent);
}

.sheet-note-body {
  margin: 0;
  color: var(--mc-muted);
  font-size: 11.5px;
  line-height: 1.45;
}

.sheet-position {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  border: 1px solid rgb(232 97 47 / 40%);
  border-radius: 6px;
  background: #fff6f2;
  font-family: var(--mc-font-mono);
}

.sheet-position-page {
  margin: 0;
  color: var(--ed-accent-text);
  font-size: 11.5px;
  font-weight: 600;
  line-height: 15px;
}

.sheet-position-slot {
  margin: 0;
  color: var(--mc-muted);
  font-size: 11px;
  line-height: 15px;
}
</style>
