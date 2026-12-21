<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import { PAGE_IDS, getPageNumber, type PageId } from '~/types/zine'
import { useZineDragState } from '~/composables/use_zine_drag_state'
import { useZineEditorView } from '~/composables/use_zine_editor_view'
import { useZinePageLabels } from '~/composables/use_zine_page_labels'
import Icon from '~/components/ui/icon.vue'

// Shown over the canvas while files are dragged across the editor. It states either
// the .fanzine import behavior or the photo batch rule (one image per page in reading order).
const { t, locale, currentLocale } = useI18n()
const { dragKind, dragFileCount } = useZineDragState()
const { dropStartPageId, dropTargetPageIds } = useZineEditorView()
const { pageName, pagePlace } = useZinePageLabels()

// null when the browser does not say how many files are being dragged;
// 0 when it does and none of them is an image.
const isFanzineDrag = computed(() => dragKind.value === 'fanzine')
const count = computed(() => dragFileCount.value)
const hasNoImages = computed(() => !isFanzineDrag.value && count.value === 0)
const targets = computed(() => dropTargetPageIds.value)
const available = computed(() => PAGE_IDS.length - PAGE_IDS.indexOf(dropStartPageId.value))

// "portada, 1, 2 y 3" / "front cover, 1, 2, and 3".
const listFormat = computed(
  () => new Intl.ListFormat(currentLocale.value?.language ?? locale.value, { type: 'conjunction' })
)

// In the reading order the inner pages go by their number alone.
function readingName(pageId: PageId) {
  const number = getPageNumber(pageId)
  return number === null ? pageName(pageId) : String(number)
}

const title = computed(() => {
  if (isFanzineDrag.value) return t('editor.drop.fanzineTitle')
  if (hasNoImages.value) return t('editor.drop.onlyImages')
  if (count.value === null) return t('editor.drop.titleUnknown')
  return t('editor.drop.title', count.value)
})

const rule = computed(() => {
  const start = pagePlace(dropStartPageId.value)

  if (count.value === null) return t('editor.drop.ruleUnknown', { start })
  if (count.value === 1) return t('editor.drop.ruleOne', { start })

  const order = listFormat.value.format(targets.value.map(readingName))

  if (count.value > available.value) {
    return t('editor.drop.ruleOverflow', {
      start,
      order,
      fit: t('editor.drop.fit', available.value),
    })
  }

  return t('editor.drop.ruleMany', { start, order })
})

// One photo goes on a page; several start from it.
const hint = computed(() => t('editor.drop.hint', count.value === 1 ? 1 : 2))

const diagramCount = computed(() => (count.value === null ? 3 : Math.max(1, targets.value.length)))
</script>

<template>
  <div class="drop" aria-hidden="true">
    <p class="drop-title">
      {{ title }}
    </p>

    <div v-if="isFanzineDrag" class="drop-card">
      <div class="drop-file-icon">
        <Icon name="i-lucide-file-archive" aria-hidden="true" />
      </div>
      <p class="drop-rule-title">
        {{ t('editor.drop.fanzineCardTitle') }}
      </p>
      <p class="drop-rule">
        {{ t('editor.drop.fanzineCardBody') }}
      </p>
    </div>

    <div v-else-if="!hasNoImages" class="drop-card">
      <div class="drop-diagram">
        <span v-for="index in diagramCount" :key="index" class="drop-mini" />
      </div>
      <p class="drop-rule-title">
        {{ t('editor.drop.ruleTitle') }}
      </p>
      <p class="drop-rule">
        {{ rule }}
      </p>
    </div>

    <p v-if="!isFanzineDrag && !hasNoImages" class="drop-hint">
      {{ hint }}
    </p>
  </div>
</template>

<style scoped>
.drop {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 20px;
  padding: 16px;
  background: rgb(14 31 26 / 90%);
  backdrop-filter: blur(4px);
  pointer-events: none;
}

.drop-title {
  margin: 0;
  color: var(--mc-mat-text);
  font-family: var(--mc-font-display);
  font-size: 28px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.15;
  text-align: center;
}

.drop-card {
  display: flex;
  width: min(420px, 100%);
  min-height: 240px;
  flex-direction: column;
  justify-content: center;
  gap: 14px;
  padding: 28px;
  border: 1px solid var(--mc-line);
  border-radius: 8px;
  background: var(--mc-bg);
  box-shadow: 0 24px 64px rgb(7 18 15 / 45%);
  color: var(--mc-ink);
}

.drop-diagram {
  display: flex;
  align-items: flex-end;
  gap: 6px;
}

.drop-file-icon {
  display: grid;
  width: 44px;
  height: 44px;
  place-items: center;
  border: 1px solid rgb(232 97 47 / 35%);
  border-radius: 6px;
  background: #fff5f0;
  color: var(--mc-accent);
}

.drop-file-icon .iconify {
  width: 22px;
  height: 22px;
}

.drop-mini {
  flex: 0 1 42px;
  aspect-ratio: 44 / 62;
  border: 1.5px solid var(--mc-ink);
  border-radius: 2px;
  background: var(--mc-surface);
  box-shadow: inset 0 0 0 3px #ffffff;
}

.drop-mini:first-child {
  border-color: var(--mc-accent);
  background: #fff5f0;
}

.drop-rule-title {
  margin: 0;
  color: var(--mc-ink);
  font-family: var(--mc-font-display);
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.1;
}

.drop-rule {
  margin: 0;
  color: var(--mc-muted);
  font-size: 14px;
  line-height: 1.45;
}

.drop-hint {
  margin: 0;
  color: var(--mc-mat-muted);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  line-height: 16px;
  text-align: center;
}
</style>
