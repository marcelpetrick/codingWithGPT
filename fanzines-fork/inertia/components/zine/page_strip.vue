<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import { usePageSpreadNavigator } from '~/composables/use_page_spread_navigator'
import { useZinePageLabels } from '~/composables/use_zine_page_labels'
import PageMini from '~/components/zine/page_mini.vue'

const MINI_WIDTH = 34

const { t } = useI18n()
const { pageLabel, pageShortLabel } = useZinePageLabels()
const {
  spreadPageGroups,
  isActive,
  isDropTarget,
  choosePage,
  onTileDragOver,
  onTileDragLeave,
  onTileDrop,
} = usePageSpreadNavigator(true)

const groups = computed(() =>
  spreadPageGroups.value.map((pageIds) => ({
    pageIds,
    label: pageIds.map(pageShortLabel).join(' · '),
  }))
)
</script>

<template>
  <nav class="strip" :aria-label="t('editor.sidebar.label')">
    <div
      v-for="group in groups"
      :key="group.pageIds.join()"
      class="group"
      :class="{ 'is-active': group.pageIds.some(isActive) }"
    >
      <div class="pages">
        <button
          v-for="pageId in group.pageIds"
          :key="pageId"
          type="button"
          class="page"
          :aria-label="pageLabel(pageId)"
          :aria-current="isActive(pageId) ? 'page' : undefined"
          :data-testid="`page-tile-${pageId}`"
          @click="choosePage(pageId)"
          @dragover="onTileDragOver($event, pageId)"
          @dragleave="onTileDragLeave($event, pageId)"
          @drop="onTileDrop($event, pageId)"
        >
          <PageMini
            :page-id="pageId"
            :width="MINI_WIDTH"
            :active="isActive(pageId)"
            :drop-target="isDropTarget(pageId)"
          />
        </button>
      </div>
      <span class="label" aria-hidden="true">{{ group.label }}</span>
    </div>
  </nav>
</template>

<style scoped>
.strip {
  --mini-empty-opacity: 0.72;
  display: flex;
  flex: none;
  align-items: flex-end;
  gap: 12px;
  padding: 9px 12px calc(14px + env(safe-area-inset-bottom, 0px));
  overflow-x: auto;
  border-top: 1px solid var(--mc-line);
  background: var(--mc-bg);
  scrollbar-width: none;
}

/* Centred when it fits; on the narrowest phones it scrolls from the first page. */
.group:first-child {
  margin-left: auto;
}

.group:last-child {
  margin-right: auto;
}

.group {
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 11px;
  font-weight: 500;
  line-height: 14px;
}

.group.is-active {
  color: var(--mc-ink);
  font-weight: 600;
}

.pages {
  display: flex;
  gap: 2px;
}

.page {
  width: 34px;
  height: 48px;
  padding: 0;
  border: 0;
  background: transparent;
}

.label {
  white-space: nowrap;
}
</style>
