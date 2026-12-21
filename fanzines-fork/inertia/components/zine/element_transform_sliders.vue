<script setup lang="ts">
import { computed, type CSSProperties } from 'vue'
import { useI18n } from '~/composables/use_i18n'

const MIN_OPACITY = 10

const props = defineProps<{
  opacity: number
  rotation: number
}>()

const emit = defineEmits<{
  'update:opacity': [value: number]
  'update:rotation': [value: number]
}>()

const { t } = useI18n()

const opacityPercent = computed(() => Math.round(props.opacity * 100))
const rotationDegrees = computed(() => Math.round(props.rotation))

const opacityFill = computed<CSSProperties>(() => ({
  '--fill': `${((opacityPercent.value - MIN_OPACITY) / (100 - MIN_OPACITY)) * 100}%`,
}))

const rotationFill = computed<CSSProperties>(() => ({
  '--fill': `${((rotationDegrees.value + 180) / 360) * 100}%`,
}))

function onOpacityInput(event: Event) {
  const value = Number.parseFloat((event.target as HTMLInputElement).value)
  if (Number.isNaN(value)) return
  emit('update:opacity', value / 100)
}

function onRotationInput(event: Event) {
  const value = Number.parseFloat((event.target as HTMLInputElement).value)
  if (Number.isNaN(value)) return
  emit('update:rotation', value)
}
</script>

<template>
  <div class="sliders">
    <label class="slider">
      <span class="slider-label">{{ t('editor.inspector.opacity') }}</span>
      <input
        type="range"
        class="ed-range"
        :min="MIN_OPACITY"
        max="100"
        step="1"
        :value="opacityPercent"
        :style="opacityFill"
        @input="onOpacityInput"
      />
      <span class="slider-value">{{ opacityPercent }}%</span>
    </label>
    <label class="slider">
      <span class="slider-label">{{ t('editor.inspector.rotation') }}</span>
      <input
        type="range"
        class="ed-range"
        min="-180"
        max="180"
        step="1"
        :value="rotationDegrees"
        :style="rotationFill"
        @input="onRotationInput"
      />
      <span class="slider-value">{{ rotationDegrees }}°</span>
    </label>
  </div>
</template>

<style scoped>
.sliders {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.slider {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 28px;
}

.slider-label {
  flex: none;
  width: 68px;
  color: var(--mc-muted);
  font-size: 12.5px;
  font-weight: 600;
}

.slider-value {
  flex: none;
  width: 44px;
  color: var(--mc-ink);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  font-weight: 500;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
</style>
