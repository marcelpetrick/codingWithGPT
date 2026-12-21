<script setup lang="ts">
import { computed, ref, watch } from 'vue'

const props = defineProps<{
  modelValue: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace(/^#/, '')
  if (clean.length !== 6) return { h: 0, s: 0, v: 0 }

  const r = Number.parseInt(clean.slice(0, 2), 16) / 255
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255

  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const delta = max - min

  let h = 0
  if (delta !== 0) {
    if (max === r) {
      h = 60 * (((g - b) / delta) % 6)
    } else if (max === g) {
      h = 60 * ((b - r) / delta + 2)
    } else {
      h = 60 * ((r - g) / delta + 4)
    }
  }

  if (h < 0) h += 360
  const s = max === 0 ? 0 : delta / max
  return { h, s, v: max }
}

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = v - c

  let r = 0
  let g = 0
  let b = 0

  if (h < 60) {
    r = c
    g = x
  } else if (h < 120) {
    r = x
    g = c
  } else if (h < 180) {
    g = c
    b = x
  } else if (h < 240) {
    g = x
    b = c
  } else if (h < 300) {
    r = x
    b = c
  } else {
    r = c
    b = x
  }

  const toHex = (channel: number) =>
    Math.round((channel + m) * 255)
      .toString(16)
      .padStart(2, '0')

  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

const initial = hexToHsv(props.modelValue)
const hue = ref(initial.h)
const saturation = ref(initial.s)
const value = ref(initial.v)

const selectorRef = ref<HTMLElement | null>(null)
const trackRef = ref<HTMLElement | null>(null)

watch(
  () => props.modelValue,
  (next) => {
    const currentHex = hsvToHex(hue.value, saturation.value, value.value)
    if (next.toLowerCase() === currentHex) return
    const parsed = hexToHsv(next)
    hue.value = parsed.h
    saturation.value = parsed.s
    value.value = parsed.v
  }
)

const pureHueColor = computed(() => `hsl(${hue.value} 100% 50%)`)
const selectorThumbStyle = computed(() => ({
  left: `${saturation.value * 100}%`,
  top: `${(1 - value.value) * 100}%`,
  background: hsvToHex(hue.value, saturation.value, value.value),
}))
const trackThumbStyle = computed(() => ({
  top: `${(hue.value / 360) * 100}%`,
  background: pureHueColor.value,
}))

function emitColor() {
  emit('update:modelValue', hsvToHex(hue.value, saturation.value, value.value))
}

function updateFromSelector(event: PointerEvent) {
  const rect = selectorRef.value?.getBoundingClientRect()
  if (!rect || rect.width === 0 || rect.height === 0) return

  saturation.value = clamp((event.clientX - rect.left) / rect.width, 0, 1)
  value.value = clamp(1 - (event.clientY - rect.top) / rect.height, 0, 1)
  emitColor()
}

function startSelectorDrag(event: PointerEvent) {
  const target = selectorRef.value
  if (!target) return
  target.setPointerCapture(event.pointerId)
  updateFromSelector(event)
}

function moveSelectorDrag(event: PointerEvent) {
  if (!selectorRef.value?.hasPointerCapture(event.pointerId)) return
  updateFromSelector(event)
}

function endSelectorDrag(event: PointerEvent) {
  if (!selectorRef.value?.hasPointerCapture(event.pointerId)) return
  selectorRef.value.releasePointerCapture(event.pointerId)
}

function updateFromTrack(event: PointerEvent) {
  const rect = trackRef.value?.getBoundingClientRect()
  if (!rect || rect.height === 0) return

  hue.value = clamp(((event.clientY - rect.top) / rect.height) * 360, 0, 359.99)
  emitColor()
}

function startTrackDrag(event: PointerEvent) {
  const target = trackRef.value
  if (!target) return
  target.setPointerCapture(event.pointerId)
  updateFromTrack(event)
}

function moveTrackDrag(event: PointerEvent) {
  if (!trackRef.value?.hasPointerCapture(event.pointerId)) return
  updateFromTrack(event)
}

function endTrackDrag(event: PointerEvent) {
  if (!trackRef.value?.hasPointerCapture(event.pointerId)) return
  trackRef.value.releasePointerCapture(event.pointerId)
}
</script>

<template>
  <div class="ui-color-picker">
    <div class="ui-cp-picker">
      <div
        ref="selectorRef"
        class="ui-cp-selector"
        :style="{ backgroundColor: pureHueColor }"
        @pointerdown="startSelectorDrag"
        @pointermove="moveSelectorDrag"
        @pointerup="endSelectorDrag"
        @pointercancel="endSelectorDrag"
      >
        <div class="ui-cp-selector-bg" />
        <div class="ui-cp-selector-thumb" :style="selectorThumbStyle" />
      </div>

      <div
        ref="trackRef"
        class="ui-cp-track"
        @pointerdown="startTrackDrag"
        @pointermove="moveTrackDrag"
        @pointerup="endTrackDrag"
        @pointercancel="endTrackDrag"
      >
        <div class="ui-cp-track-thumb" :style="trackThumbStyle" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.ui-cp-picker {
  display: flex;
  gap: 10px;
  user-select: none;
  touch-action: none;
}

.ui-cp-selector,
.ui-cp-track {
  position: relative;
  height: 160px;
  border: 1px solid var(--mc-line);
  border-radius: 4px;
  background-clip: padding-box;
  cursor: pointer;
}

.ui-cp-selector {
  flex: 1;
}

.ui-cp-selector-bg {
  position: absolute;
  inset: 0;
  border-radius: 3px;
  background:
    linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent);
}

.ui-cp-selector-thumb,
.ui-cp-track-thumb {
  position: absolute;
  width: 16px;
  height: 16px;
  border: 2px solid var(--mc-ink);
  border-radius: 50%;
  box-shadow: 0 0 0 2px #ffffff;
  pointer-events: none;
}

.ui-cp-selector-thumb {
  transform: translate(-50%, -50%);
}

.ui-cp-track {
  flex: none;
  width: 18px;
  background: linear-gradient(
    to bottom,
    #ff0000 0%,
    #ffff00 17%,
    #00ff00 33%,
    #00ffff 50%,
    #0000ff 67%,
    #ff00ff 83%,
    #ff0000 100%
  );
}

.ui-cp-track-thumb {
  left: 0;
  transform: translateY(-50%);
}
</style>
