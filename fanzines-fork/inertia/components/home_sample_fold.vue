<script setup lang="ts">
import HouseZinePage, { type HousePageNumber } from '~/components/house_zine_page.vue'
import Icon from '~/components/ui/icon.vue'
import { useI18n } from '~/composables/use_i18n'
import { PAGE_IDS } from '~/types/zine'
import { IMPOSED_PAGE_IDS, IMPOSITION_SLOTS } from '~/utils/zine_layout'

defineProps<{ step: string }>()
const { t } = useI18n()

const rows = [0, 1].map((row) =>
  IMPOSED_PAGE_IDS.filter((id) => IMPOSITION_SLOTS[id].row === row).map(
    (id) => (PAGE_IDS.indexOf(id) + 1) as HousePageNumber
  )
)
</script>

<template>
  <div
    class="fold-space"
    role="img"
    :aria-label="step === 'pliego' ? t('home.how.sheetAlt') : t(`home.stage.steps.${step}.title`)"
  >
    <div class="sheet" :data-step="step" aria-hidden="true">
      <div v-if="step === 'leer'" class="booklet">
        <HouseZinePage :page-number="6" size="preview" />
        <HouseZinePage :page-number="7" size="preview" />
      </div>
      <template v-else>
        <div class="fold-hint">
          <Icon name="i-lucide-arrow-down" />
          {{ t('home.stage.steps.doblar.ghostNote') }}
        </div>
        <div v-for="(row, i) in rows" :key="i" class="half" :class="i === 0 ? 'top' : 'bottom'">
          <div v-for="num in row" :key="num" class="panel">
            <HouseZinePage :page-number="num" :flipped="i === 0" />
          </div>
        </div>
        <div v-if="step === 'cortar'" class="cut">
          <Icon name="i-lucide-scissors" />
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.fold-space {
  display: grid;
  min-height: 0;
  place-items: center;
  container-type: size;
}
.sheet {
  position: relative;
  width: min(99cqw, 136cqh);
  aspect-ratio: 297/210;
  perspective: 1000px;
  cursor: pointer;
}
.booklet,
.half,
.fold-hint {
  position: absolute;
  inset: 0;
  display: flex;
  box-shadow: 0 12px 25px #0e201d55;
}
.booklet::after {
  position: absolute;
  inset: 0;
  content: '';
  background: linear-gradient(90deg, transparent 45%, #15171633 50%, transparent 55%);
}
.half,
.fold-hint {
  height: 50%;
}
.fold-hint {
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: 1px dashed var(--mc-mat-line);
  box-shadow: none;
  font: 500 12px var(--mc-font-mono);
  color: var(--mc-mat-muted);
  text-align: center;
}
.fold-hint svg {
  width: 16px;
  height: 16px;
}
.top {
  transform-origin: bottom;
  transition:
    transform 0.75s ease,
    opacity 0.03s;
}
.bottom {
  top: 50%;
}
.panel {
  width: 25%;
  position: relative;
}
.panel + .panel::after {
  content: '';
  position: absolute;
  inset: 0;
  border-left: 1px dashed var(--mc-guide);
}
[data-step='doblar'] .top {
  transform: rotateX(90deg);
  opacity: 0;
  transition-delay: 0s, 0.7s;
}
[data-step='cortar'] .half {
  filter: brightness(0.77);
}
.cut {
  position: absolute;
  left: 25%;
  top: 50%;
  width: 50%;
  transform: translateY(-50%);
  border-top: 4px dashed var(--mc-accent);
  background: white;
  box-shadow: 0 0 0 1.5px white;
}
.cut svg {
  position: absolute;
  left: 0;
  width: 30px;
  height: 30px;
  padding: 6px;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  color: var(--mc-accent-hover);
  background: white;
  box-shadow: 0 2px 5px #0003;
}
@media (prefers-reduced-motion: no-preference) {
  .cut svg {
    animation: cut 1.55s 0.75s both ease-in-out;
  }
}
@keyframes cut {
  from {
    left: 0;
  }
  to {
    left: 100%;
  }
}
@media (prefers-reduced-motion: reduce) {
  .top {
    transition: none;
  }
}
</style>
