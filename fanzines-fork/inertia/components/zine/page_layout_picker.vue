<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import {
  PAGE_LAYOUTS,
  PAGE_LAYOUT_CATEGORIES,
  type PageLayoutCategory,
  type PageLayoutId,
} from '~/utils/page_layouts'
import { useZineStore } from '~/composables/use_zine_store'
import { usePageLayouts } from '~/composables/use_page_layouts'
import { useZinePageLabels } from '~/composables/use_zine_page_labels'
import LayoutPreview from '~/components/zine/layout_preview.vue'
import Icon from '~/components/ui/icon.vue'

// The layout catalog, in the inspector's Layouts tab while nothing is selected.
// A click adds a layout to the open page; a drag drops it on the canvas or on any page miniature.
const emit = defineEmits<{ applied: [] }>()

const { t } = useI18n()
const { state } = useZineStore()
const { pagePlace } = useZinePageLabels()
const {
  draggedLayoutId,
  lastStamp,
  layoutName,
  buildLayout,
  applyLayout,
  removeStamp,
  startLayoutDrag,
  endLayoutDrag,
} = usePageLayouts()

const titleId = useId()
const activeCategory = ref<PageLayoutCategory>(PAGE_LAYOUT_CATEGORIES[0])
const page = computed(() => pagePlace(state.value.selectedPageId))
// A phone can't drag a card, so the intro only offers it where there is a mouse.
const canDrag =
  typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches

// Rebuilt when the language or active category changes, so the miniatures show the current texts.
const visibleLayouts = computed(() =>
  PAGE_LAYOUTS.filter((layout) => layout.category === activeCategory.value).map((layout) => ({
    id: layout.id,
    name: layoutName(layout.id),
    backgroundColor: 'backgroundColor' in layout ? layout.backgroundColor : undefined,
    elements: buildLayout(layout.id),
  }))
)

function add(layoutId: PageLayoutId) {
  applyLayout(layoutId, state.value.selectedPageId, 'click')
  emit('applied')
}

function undoLast() {
  if (lastStamp.value) removeStamp(lastStamp.value, 'inspector')
}
</script>

<template>
  <section class="layouts" :aria-labelledby="titleId">
    <h2 :id="titleId" class="sr-only">
      {{ t('editor.layouts.title') }}
    </h2>

    <div class="chips" role="group" :aria-label="t('editor.layouts.categoryFilterLabel')">
      <button
        v-for="category in PAGE_LAYOUT_CATEGORIES"
        :key="category"
        type="button"
        class="chip"
        :class="{ 'is-active': activeCategory === category }"
        :aria-pressed="activeCategory === category"
        :data-testid="`layout-category-${category}`"
        @click="activeCategory = category"
      >
        {{ t(`editor.layouts.categories.${category}`) }}
      </button>
    </div>

    <p class="intro">
      {{ t(canDrag ? 'editor.layouts.intro' : 'editor.layouts.introTouch', { page }) }}
    </p>

    <button v-if="lastStamp" type="button" class="ed-btn-line undo" @click="undoLast">
      <Icon name="i-lucide-undo-2" aria-hidden="true" />
      <span class="undo-label">{{
        t('editor.layouts.remove', { layout: layoutName(lastStamp.layoutId) })
      }}</span>
    </button>

    <ul class="grid">
      <li v-for="layout in visibleLayouts" :key="layout.id">
        <button
          type="button"
          class="card"
          :class="{
            'is-dragging': draggedLayoutId === layout.id,
            'is-applied': lastStamp?.layoutId === layout.id,
          }"
          draggable="true"
          :aria-label="t('editor.layouts.add', { layout: layout.name, page })"
          :title="layout.name"
          @click="add(layout.id)"
          @dragstart="startLayoutDrag($event, layout.id)"
          @dragend="endLayoutDrag"
        >
          <span class="card-page">
            <LayoutPreview :elements="layout.elements" :background-color="layout.backgroundColor" />
          </span>
          <span class="card-name">{{ layout.name }}</span>
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.layouts {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.chip {
  height: 28px;
  padding: 0 11px;
  border: 1px solid transparent;
  border-radius: 999px;
  background: var(--mc-surface);
  color: var(--mc-muted);
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
  transition:
    background 160ms ease,
    color 160ms ease,
    border-color 160ms ease;
}

.chip:hover:not(.is-active) {
  border-color: var(--mc-line);
  color: var(--mc-ink);
}

.chip.is-active {
  background: var(--mc-ink);
  color: var(--mc-bg);
}

.intro {
  margin: 0;
  color: var(--mc-muted);
  font-size: 12px;
  line-height: 1.4;
}

.undo {
  width: 100%;
  justify-content: flex-start;
}

.undo-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.card {
  display: flex;
  width: 100%;
  flex-direction: column;
  gap: 6px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--mc-ink);
  text-align: left;
  cursor: grab;
}

.card:active {
  cursor: grabbing;
}

.card-page {
  display: block;
  aspect-ratio: 74.25 / 105;
  overflow: hidden;
  border: 1px solid var(--mc-line);
  border-radius: 4px;
  background: #ffffff;
  transition:
    border-color 160ms ease,
    box-shadow 160ms ease;
}

.card:hover .card-page {
  border-color: var(--mc-ink);
  box-shadow: 0 4px 12px rgb(21 23 22 / 10%);
}

.card.is-applied .card-page {
  border-color: var(--mc-accent);
  box-shadow: 0 0 0 1px var(--mc-accent);
}

.card.is-applied .card-name {
  color: var(--mc-accent-hover);
}

.card.is-dragging .card-page {
  border-color: var(--mc-accent);
  opacity: 0.55;
}

.card-name {
  font-size: 12px;
  font-weight: 600;
  line-height: 15px;
}
</style>
