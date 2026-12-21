<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import { NO_PAINT, TEXT_COLOR_OPTIONS } from '~/types/zine'
import { isDarkBackgroundColor, parseHex } from '~/utils/page_background'
import Icon from '~/components/ui/icon.vue'
import ColorWheel from '~/components/ui/color_wheel.vue'

type PresetColor = (typeof TEXT_COLOR_OPTIONS)[number]

// Every value is a key of the `editor.inspector.colors` messages.
const colorNames: Record<PresetColor, string> = {
  '#0b0a09': 'black',
  '#ffffff': 'white',
  '#d25a36': 'orange',
  '#e9ff5c': 'acid',
  '#2f5bea': 'blue',
}

// A text's colour, a shape's fill or stroke. Colours are stored as lowercase '#rrggbb',
// like the presets, and 'transparent' when "None" is picked.
const color = defineModel<string>({ required: true })

const props = defineProps<{
  // The row label ("Colour", "Fill") and the name of the swatch group for screen readers.
  label: string
  groupLabel: string
  // Offers a "None" swatch first, named by this label ("No fill").
  noneLabel?: string
  // "None" can't be picked: a shape with neither fill nor stroke would vanish.
  noneDisabled?: boolean
  // The label sits above the swatches, which then take the whole width.
  stacked?: boolean
  // Optional preset swatch colors; defaults to TEXT_COLOR_OPTIONS.
  presets?: readonly string[]
  // Optional localized names keyed by lowercase '#rrggbb' preset hex.
  presetLabels?: Record<string, string>
}>()

// The custom picker opens on ink when no colour is set.
const FALLBACK_HEX = TEXT_COLOR_OPTIONS[0]

const { t } = useI18n()
const id = useId()
const panelId = `${id}-custom`

const customOpen = ref(false)
const customButton = ref<HTMLButtonElement | null>(null)
const panel = ref<HTMLElement | null>(null)

const activePresets = computed(() => props.presets ?? TEXT_COLOR_OPTIONS)
const currentHex = computed(() => parseHex(color.value))
const isNone = computed(() => color.value === NO_PAINT)
const isCustom = computed(
  () =>
    Boolean(color.value) &&
    !isNone.value &&
    !activePresets.value.some((preset) => preset.toLowerCase() === color.value.toLowerCase())
)
const hexLabel = computed(
  () => currentHex.value?.toUpperCase() ?? (isNone.value ? '' : color.value)
)
const swatchCount = computed(() => activePresets.value.length + (props.noneLabel ? 2 : 1))

const customLabel = computed(() =>
  isCustom.value
    ? t('editor.inspector.colors.customSelected', { hex: hexLabel.value })
    : t('editor.inspector.colors.custom')
)

const customStyle = computed(() => (isCustom.value ? { background: color.value } : undefined))
const customOnDark = computed(
  () => isCustom.value && currentHex.value !== null && isDarkBackgroundColor(currentHex.value)
)

function choose(value: string) {
  if (value !== color.value) color.value = value
}

function pick(value: string | undefined) {
  const hex = value ? parseHex(value) : null
  if (hex) choose(hex)
}

function presetLabel(preset: string) {
  const normalized = preset.toLowerCase()

  if (props.presetLabels?.[normalized]) {
    return props.presetLabels[normalized]
  }

  const defaultKey = colorNames[normalized as PresetColor]
  if (defaultKey) {
    return t(`editor.inspector.colors.${defaultKey}`)
  }

  return preset.toUpperCase()
}

// The field applies a colour as soon as its six digits are in; shorter codes wait for
// Enter or for the field to lose focus.
function onHexInput(event: Event) {
  const input = event.target as HTMLInputElement
  if (input.value.trim().replace(/^#/, '').length !== 6) return

  const hex = parseHex(input.value)
  if (hex) choose(hex)
}

// A code that isn't a colour snaps back to the one applied.
function onHexChange(event: Event) {
  const input = event.target as HTMLInputElement
  const hex = parseHex(input.value)

  if (hex) choose(hex)
  input.value = hex?.toUpperCase() ?? hexLabel.value
}

async function toggleCustom() {
  customOpen.value = !customOpen.value
  if (!customOpen.value) return

  await nextTick()
  panel.value?.scrollIntoView({ block: 'nearest' })
}

// Esc closes the picker before it reaches the editor, where it would drop the selection
// (or, on mobile, close the drawer).
function closeCustom(event: KeyboardEvent) {
  if (!customOpen.value) return

  event.stopPropagation()
  customOpen.value = false
  customButton.value?.focus()
}
</script>

<template>
  <div class="color" :class="{ 'is-stacked': stacked }">
    <div class="row">
      <span class="row-label">{{ label }}</span>
      <div class="swatches" :style="{ '--swatches': swatchCount }">
        <div class="presets" role="radiogroup" :aria-label="groupLabel">
          <label
            v-if="noneLabel"
            class="swatch is-none"
            :class="{ 'is-active': isNone, 'is-disabled': noneDisabled && !isNone }"
            :title="noneLabel"
          >
            <input
              type="radio"
              class="sr-only"
              :name="`${id}-color`"
              :aria-label="noneLabel"
              :checked="isNone"
              :disabled="noneDisabled && !isNone"
              @change="choose(NO_PAINT)"
            />
            <span>
              <svg viewBox="0 0 10 10" preserveAspectRatio="none" aria-hidden="true">
                <line x1="0" y1="10" x2="10" y2="0" />
              </svg>
            </span>
          </label>
          <label
            v-for="preset in activePresets"
            :key="preset"
            class="swatch"
            :class="{ 'is-active': color.toLowerCase() === preset.toLowerCase() }"
            :title="presetLabel(preset)"
          >
            <input
              type="radio"
              class="sr-only"
              :name="`${id}-color`"
              :aria-label="presetLabel(preset)"
              :checked="color.toLowerCase() === preset.toLowerCase()"
              @change="choose(preset)"
            />
            <span :style="{ background: preset }" />
          </label>
        </div>

        <button
          ref="customButton"
          type="button"
          class="swatch is-custom"
          :class="{ 'is-active': isCustom, 'is-on-dark': customOnDark }"
          :aria-label="customLabel"
          :title="t('editor.inspector.colors.custom')"
          :aria-expanded="customOpen"
          :aria-controls="panelId"
          @click="toggleCustom"
          @keydown.esc="closeCustom"
        >
          <span :style="customStyle">
            <Icon name="i-lucide-palette" aria-hidden="true" />
          </span>
        </button>
      </div>
    </div>

    <div
      v-if="customOpen"
      :id="panelId"
      ref="panel"
      class="custom"
      role="group"
      :aria-label="t('editor.inspector.colors.custom')"
      @keydown.esc="closeCustom"
    >
      <!-- Pointer and touch only: the hex field below is the keyboard's way in. -->
      <ColorWheel
        class="picker"
        :model-value="currentHex ?? FALLBACK_HEX"
        @update:model-value="pick"
      />

      <label class="ed-field">
        <span class="ed-field-label">{{ t('editor.inspector.hex') }}</span>
        <span class="ed-field-value">
          <input
            type="text"
            maxlength="7"
            spellcheck="false"
            autocomplete="off"
            autocapitalize="characters"
            :value="hexLabel"
            @input="onHexInput"
            @change="onHexChange"
          />
        </span>
      </label>
    </div>
  </div>
</template>

<style scoped>
.color {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.row-label {
  flex: none;
  color: var(--mc-muted);
  font-size: 12px;
  font-weight: 600;
}

/* Six equal squares (seven with "None"): 34px in the desktop inspector, up to 40px on a
   phone. The presets keep their own radiogroup box and line up with the custom swatch
   through subgrid. */
.swatches {
  display: grid;
  flex: 1;
  grid-template-columns: repeat(var(--swatches), minmax(0, 40px));
  gap: 6px;
}

.presets {
  display: grid;
  grid-column: span calc(var(--swatches) - 1);
  grid-template-columns: subgrid;
}

.color.is-stacked .row {
  flex-direction: column;
  align-items: stretch;
}

.swatch {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 1;
  padding: 0;
  border: 2px solid transparent;
  border-radius: 5px;
  background: transparent;
  cursor: pointer;
}

/* The presets are labels around hidden radio inputs: the label shows the focus ring
   its input cannot. The custom swatch is a button and gets the editor's own ring. */
.swatch:has(:focus-visible) {
  outline: 2px solid var(--ed-focus);
  outline-offset: 2px;
}

.swatch span {
  display: block;
  width: 100%;
  height: 100%;
  border: 1px solid rgb(21 23 22 / 14%);
  border-radius: 3px;
}

/* A sliver of paper between the frame and the colour, so black reads as selected too. */
.swatch.is-active {
  padding: 1px;
  border-color: var(--mc-ink);
}

/* "None": paper crossed out. */
.swatch.is-none span {
  background: #ffffff;
}

.swatch.is-none svg {
  display: block;
  width: 100%;
  height: 100%;
}

.swatch.is-none line {
  stroke: var(--mc-ink);
  stroke-width: 1.5px;
  vector-effect: non-scaling-stroke;
}

.swatch.is-none.is-disabled {
  cursor: default;
  opacity: 0.35;
}

/* Before a custom colour is chosen, the swatch is an empty slot with a palette. */
.swatch.is-custom span {
  display: grid;
  place-items: center;
  border: 1px dashed var(--mc-muted);
  color: var(--mc-ink);
  transition: border-color 160ms ease;
}

.swatch.is-custom:hover:not(.is-active) span {
  border-color: var(--mc-ink);
}

.swatch.is-custom.is-active span {
  border: 1px solid rgb(21 23 22 / 14%);
}

.swatch.is-custom.is-on-dark span {
  color: #ffffff;
}

.swatch.is-custom .iconify {
  width: 15px;
  height: 15px;
}

.custom {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.custom .ed-field input {
  font-family: var(--mc-font-mono);
  text-transform: uppercase;
}
</style>
