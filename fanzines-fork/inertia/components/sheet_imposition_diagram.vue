<script setup lang="ts">
import { computed } from 'vue'
import { useZinePageLabels } from '~/composables/use_zine_page_labels'
import Icon from '~/components/ui/icon.vue'
import { getPageNumber } from '~/types/zine'
import { IMPOSED_PAGE_IDS, IMPOSITION_SLOTS } from '~/utils/zine_layout'

withDefaults(
  defineProps<{
    ariaLabel?: string
    ariaHidden?: boolean
  }>(),
  {
    ariaLabel: undefined,
    ariaHidden: false,
  }
)

const { pageShortLabel } = useZinePageLabels()

const panels = computed(() =>
  IMPOSED_PAGE_IDS.map((pageId) => {
    const num = getPageNumber(pageId)
    return {
      label: num === null ? pageShortLabel(pageId) : String(num),
      flipped: IMPOSITION_SLOTS[pageId].rotation === 180,
      word: num === null,
      cover: pageId === 'front-cover',
    }
  })
)
</script>

<template>
  <div
    class="imposition-grid"
    :role="ariaHidden ? undefined : 'img'"
    :aria-label="ariaHidden ? undefined : ariaLabel"
    :aria-hidden="ariaHidden ? 'true' : undefined"
  >
    <span
      v-for="panel in panels"
      :key="panel.label"
      class="imposition-panel"
      :class="{
        'is-flipped': panel.flipped,
        'is-word': panel.word,
        'is-cover': panel.cover,
      }"
    >
      <span class="imposition-label">{{ panel.label }}</span>
    </span>
    <span class="imposition-cut-line" aria-hidden="true" />
    <span class="imposition-cut-badge" aria-hidden="true">
      <Icon class="imposition-cut-icon" name="i-lucide-scissors" />
    </span>
  </div>
</template>

<style scoped>
.imposition-grid {
  container-type: inline-size;
  position: relative;
  display: grid;
  width: 100%;
  aspect-ratio: 297 / 210;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  grid-template-rows: repeat(2, minmax(0, 1fr));
  border: 1px solid var(--mc-ink);
  background: #ffffff;
}

.imposition-panel {
  display: grid;
  place-items: center;
  padding: 1.5cqi;
  border-right: 1px dashed var(--mc-guide);
  border-bottom: 1px dashed var(--mc-guide);
  color: var(--mc-ink);
  font-family: var(--mc-font-display);
  font-size: 5.2cqi;
  font-weight: 700;
  text-align: center;
}

.imposition-panel:nth-child(4n) {
  border-right: 0;
}

.imposition-panel:nth-child(n + 5) {
  border-bottom: 0;
}

.imposition-panel.is-flipped {
  color: var(--mc-muted);
}

.imposition-panel.is-flipped .imposition-label {
  display: inline-block;
  transform: rotate(180deg);
}

.imposition-panel.is-word {
  font-family: var(--mc-font-mono);
  font-size: 2.8cqi;
  font-weight: 600;
  letter-spacing: -0.02em;
  text-transform: uppercase;
}

.imposition-panel.is-cover {
  background: rgb(232 97 47 / 14%);
  color: var(--mc-accent-hover);
}

.imposition-cut-line {
  position: absolute;
  top: 50%;
  left: 25%;
  width: 50%;
  height: 0;
  border-top: 2px solid var(--mc-accent);
  transform: translateY(-50%);
  pointer-events: none;
}

.imposition-cut-badge {
  position: absolute;
  top: 50%;
  left: 50%;
  display: grid;
  width: clamp(14px, 6.2cqi, 26px);
  height: clamp(14px, 6.2cqi, 26px);
  place-items: center;
  border-radius: 50%;
  background: var(--mc-accent);
  color: var(--mc-ink);
  transform: translate(-50%, -50%);
  pointer-events: none;
}

.imposition-cut-icon {
  width: 55%;
  height: 55%;
}
</style>
