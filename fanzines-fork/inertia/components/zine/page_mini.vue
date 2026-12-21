<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import type { PageId } from '~/types/zine'
import { useZineStore } from '~/composables/use_zine_store'
import { useLayoutDragState } from '~/composables/use_page_layouts'
import ZinePageRender from '~/components/zine/zine_page_render.vue'

// The miniature of one page. The parent owns the button, the label and the size.
const props = defineProps<{
  pageId: PageId
  width: number
  active?: boolean
  // This page receives a photo (or the layout) being dragged if it is dropped now.
  dropTarget?: boolean
  // Spell out "+ foto" / "+ diseño" when actively dragging over an empty page.
  captions?: boolean
}>()

const { t } = useI18n()
const { pageHasContent } = useZineStore()
const { draggedLayoutId } = useLayoutDragState()
const hasVisualContent = computed(() => pageHasContent(props.pageId))
const dropCaption = computed(() =>
  draggedLayoutId.value ? t('editor.sidebar.addLayout') : t('editor.sidebar.addPhoto')
)
</script>

<template>
  <span
    class="mini"
    :class="{
      'is-empty': !hasVisualContent,
      'is-active': active,
      'is-target': dropTarget,
    }"
  >
    <ZinePageRender v-if="hasVisualContent" :page-id="pageId" :width="width" />
    <span v-else-if="captions && dropTarget" class="mini-caption">
      {{ dropCaption }}
    </span>
    <span v-else class="mini-empty-guide" aria-hidden="true" />
  </span>
</template>

<style scoped>
.mini {
  position: relative;
  display: grid;
  width: 100%;
  height: 100%;
  place-items: center;
  overflow: hidden;
  border-radius: 2px;
  background: #ffffff;
  box-shadow:
    inset 0 0 0 1px var(--mc-line),
    0 1px 2px rgb(21 23 22 / 6%);
}

.mini.is-empty {
  background: #ffffff;
}

.mini.is-empty:not(.is-active, .is-target) {
  opacity: var(--mini-empty-opacity, 0.92);
}

.mini.is-empty.is-target {
  background: #fff5f0;
}

.mini-empty-guide {
  position: absolute;
  inset: 5px;
  border: 1px dashed var(--mc-line);
  border-radius: 1px;
  pointer-events: none;
}

.mini-caption {
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 10.5px;
  line-height: 12px;
}

.mini.is-target .mini-caption {
  color: var(--mc-accent);
  font-weight: 600;
}

/* Inner stroke, drawn over the render. */
.mini.is-active::after,
.mini.is-target::after {
  position: absolute;
  inset: 0;
  border: 2px solid var(--mc-ink);
  border-radius: 2px;
  content: '';
  pointer-events: none;
}

.mini.is-target::after {
  border-color: var(--mc-accent);
}
</style>
