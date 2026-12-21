<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import {
  FONT_OPTIONS,
  isFillableShapeElement,
  type PatternKind,
  type ZineElement,
} from '~/types/zine'
import { isBundledFont } from '~/utils/bundled_fonts'
import { PAGE_H, PAGE_W, mmToUnits, ptToUnits, unitsToMm, unitsToPt } from '~/utils/zine_layout'
import {
  DEFAULT_STROKE_WIDTH,
  MIN_PATTERN_SPACING,
  PATTERN_PRESETS,
  hasPaint,
  hasShapeFill,
} from '~/utils/zine_shapes'
import { ZINE_TEMPLATES } from '~/utils/zine_templates'
import { useZineStore } from '~/composables/use_zine_store'
import { useZineEditorView, type InspectorTab } from '~/composables/use_zine_editor_view'
import { useZineImageImport } from '~/composables/use_zine_image_import'
import { useZinePageLabels } from '~/composables/use_zine_page_labels'
import { useSelectedElementSummary } from '~/composables/use_selected_element_summary'
import ColorPicker from '~/components/zine/color_picker.vue'
import ElementTransformSliders from '~/components/zine/element_transform_sliders.vue'
import FontPicker from '~/components/zine/font_picker.vue'
import ImageFilterPicker, { type ImageFilterPatch } from '~/components/zine/image_filter_picker.vue'
import PageBackgroundPanel from '~/components/zine/page_background_panel.vue'
import PageLayoutPicker from '~/components/zine/page_layout_picker.vue'
import Icon from '~/components/ui/icon.vue'
import {
  canFitToPage,
  useZineElementActions,
  type HorizontalAlignment,
  type VerticalAlignment,
} from '~/composables/use_zine_element_actions'

type MeasureKey = 'x' | 'y' | 'width' | 'height'

defineProps<{ showTemplatePromo: boolean }>()

// A layout added from the catalog; the mobile drawer closes to show it.
const emit = defineEmits<{ 'layout-applied': [] }>()

const MIN_FONT_SIZE = 12
const MAX_FONT_SIZE = 220
// Stroke thickness and pattern spacing, in millimetres.
const MIN_STROKE_MM = 0.1
const MAX_STROKE_MM = 5
const MAX_SPACING_MM = 20

// Every `label` below is a key of the `editor.inspector` messages.
const styleItems = ['normal', 'bold', 'italic'] as const

const textAlignItems = [
  { label: 'alignLeft', value: 'left', icon: 'i-lucide-text-align-start' },
  { label: 'alignCenter', value: 'center', icon: 'i-lucide-text-align-center' },
  { label: 'alignRight', value: 'right', icon: 'i-lucide-text-align-end' },
] as const

const horizontalAlignItems = [
  { label: 'pageLeft', value: 'left', icon: 'i-lucide-align-horizontal-justify-start' },
  { label: 'pageCenter', value: 'center', icon: 'i-lucide-align-horizontal-justify-center' },
  { label: 'pageRight', value: 'right', icon: 'i-lucide-align-horizontal-justify-end' },
] satisfies Array<{ label: string; value: HorizontalAlignment; icon: string }>

const lineStyleItems = ['solid', 'dashed', 'dotted'] as const

const patternItems = [
  { value: 'lined', icon: 'i-lucide-align-justify' },
  { value: 'dot-grid', icon: 'i-lucide-grip' },
  { value: 'square-grid', icon: 'i-lucide-grid-3x3' },
] as const satisfies ReadonlyArray<{ value: PatternKind; icon: string }>

const verticalAlignItems = [
  { label: 'pageTop', value: 'top', icon: 'i-lucide-align-vertical-justify-start' },
  { label: 'pageMiddle', value: 'middle', icon: 'i-lucide-align-vertical-justify-center' },
  { label: 'pageBottom', value: 'bottom', icon: 'i-lucide-align-vertical-justify-end' },
] satisfies Array<{ label: string; value: VerticalAlignment; icon: string }>

// Limits in page units, as before; the fields show millimetres.
const measureFields: Array<{ key: MeasureKey; min: number; max: number }> = [
  { key: 'x', min: -PAGE_W, max: PAGE_W * 2 },
  { key: 'y', min: -PAGE_H, max: PAGE_H * 2 },
  { key: 'width', min: 20, max: PAGE_W * 2 },
  { key: 'height', min: 20, max: PAGE_H * 2 },
]

const { t } = useI18n()
const {
  state,
  selectedElement,
  selectElement,
  updateElement,
  setShapeColorFill,
  clearShapeImageFill,
  updateShapeFillImage,
} = useZineStore()
const { inspectorTab, isEditingText, isTemplatesModalOpen } = useZineEditorView()
const { pageLabel, pagePlace } = useZinePageLabels()
const { applyImageFileToShape } = useZineImageImport()
const {
  coverPage,
  containPage,
  alignHorizontal,
  alignVertical,
  canAlignHorizontal,
  canAlignVertical,
  isHorizontallyAligned,
  isVerticallyAligned,
  bringForward,
  sendBackward,
  removeSelected,
} = useZineElementActions()

// Names the radio groups and tabs, so each one is a single Tab stop with arrow keys.
const groupId = useId()
const pageTabId = `${groupId}-tab-page`
const layoutsTabId = `${groupId}-tab-layouts`
const pagePanelId = `${groupId}-panel-page`
const layoutsPanelId = `${groupId}-panel-layouts`
const measuresId = `${groupId}-measures`
const pageTabRef = ref<HTMLButtonElement | null>(null)
const layoutsTabRef = ref<HTMLButtonElement | null>(null)
const shapeImageInput = ref<HTMLInputElement | null>(null)

function activateInspectorTab(tab: InspectorTab) {
  inspectorTab.value = tab
  const button = tab === 'page' ? pageTabRef.value : layoutsTabRef.value
  button?.focus()
}

function handleTablistKeydown(event: KeyboardEvent) {
  if (event.key === 'Home') {
    event.preventDefault()
    activateInspectorTab('page')
    return
  }

  if (event.key === 'End') {
    event.preventDefault()
    activateInspectorTab('layouts')
    return
  }

  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return

  event.preventDefault()
  activateInspectorTab(inspectorTab.value === 'page' ? 'layouts' : 'page')
}

// "Medidas exactas" starts closed.
const measuresOpen = ref(false)

const isEditingSelectedText = computed(
  () => isEditingText.value && selectedElement.value?.type === 'text'
)

const { title: selectedElementLabel, sizeLabel } = useSelectedElementSummary({
  editingText: isEditingSelectedText,
})

function returnToPage() {
  selectElement(null)
}

function openTemplatesModal() {
  isTemplatesModalOpen.value = true
}

// A line has a length and no height.
const visibleMeasureFields = computed(() =>
  selectedElement.value?.type === 'line'
    ? measureFields.filter((field) => field.key !== 'height')
    : measureFields
)

const selectedFillableShape = computed(() =>
  selectedElement.value && isFillableShapeElement(selectedElement.value)
    ? selectedElement.value
    : null
)

function round1(value: number) {
  return Math.round(value * 10) / 10
}

function round2(value: number) {
  return Math.round(value * 100) / 100
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

function patch(values: Partial<ZineElement> | Record<string, unknown>) {
  if (!selectedElement.value) return
  updateElement(selectedElement.value.id, values as Partial<ZineElement>)
}

function readNumber(event: Event) {
  const value = Number.parseFloat((event.target as HTMLInputElement).value)
  return Number.isNaN(value) ? null : value
}

// Typing an out-of-range or empty value snaps the field back to what was applied.
function syncField(event: Event, value: number) {
  ;(event.target as HTMLInputElement).value = String(value)
}

function measureMm(key: MeasureKey) {
  return selectedElement.value ? round1(unitsToMm(selectedElement.value[key])) : 0
}

function setMeasure(field: (typeof measureFields)[number], event: Event) {
  const millimetres = readNumber(event)

  if (millimetres !== null) {
    patch({ [field.key]: clamp(mmToUnits(millimetres), field.min, field.max) })
  }

  syncField(event, measureMm(field.key))
}

function fontSizePt(element: ZineElement) {
  return element.type === 'text' ? round1(unitsToPt(element.fontSize)) : 0
}

function setFontSize(event: Event) {
  const element = selectedElement.value
  const points = readNumber(event)

  if (points !== null) {
    patch({ fontSize: clamp(ptToUnits(points), MIN_FONT_SIZE, MAX_FONT_SIZE) })
  }

  if (element) syncField(event, fontSizePt(selectedElement.value ?? element))
}

function stepFontSize(direction: -1 | 1) {
  const element = selectedElement.value
  if (element?.type !== 'text') return

  const currentPt = fontSizePt(element)
  const step = direction > 0 ? (currentPt >= 24 ? 2 : 1) : currentPt > 24 ? 2 : 1
  const nextPt = direction > 0 ? Math.floor(currentPt) + step : Math.ceil(currentPt) - step

  patch({ fontSize: clamp(ptToUnits(nextPt), MIN_FONT_SIZE, MAX_FONT_SIZE) })
}

// X and Y are the same in every language; a line's width is its length.
function measureLabel(key: MeasureKey) {
  if (key === 'x' || key === 'y') return key.toUpperCase()
  if (key === 'width' && selectedElement.value?.type === 'line') return t('editor.inspector.length')
  return t(`editor.inspector.${key}`)
}

function strokeMm(element: ZineElement) {
  return 'strokeWidth' in element ? round2(unitsToMm(element.strokeWidth)) : 0
}

function setStrokeWidth(event: Event) {
  const millimetres = readNumber(event)

  if (millimetres !== null) {
    patch({ strokeWidth: mmToUnits(clamp(millimetres, MIN_STROKE_MM, MAX_STROKE_MM)) })
  }

  if (selectedElement.value) syncField(event, strokeMm(selectedElement.value))
}

function spacingMm(element: ZineElement) {
  return element.type === 'pattern' ? round1(unitsToMm(element.spacing)) : 0
}

function setSpacing(event: Event) {
  const millimetres = readNumber(event)

  if (millimetres !== null) {
    patch({
      spacing: clamp(mmToUnits(millimetres), MIN_PATTERN_SPACING, mmToUnits(MAX_SPACING_MM)),
    })
  }

  if (selectedElement.value) syncField(event, spacingMm(selectedElement.value))
}

function lineStyle(element: ZineElement) {
  return element.type === 'line' ? (element.dash ?? 'solid') : 'solid'
}

function setLineStyle(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  patch({ dash: value === 'dashed' || value === 'dotted' ? value : undefined })
}

// Each kind of paper comes with its own spacing, grey and weight: a dot is thicker
// than a rule.
function setPattern(kind: PatternKind) {
  patch({ pattern: kind, ...PATTERN_PRESETS[kind] })
}

function setImageFilter(filterPatch: ImageFilterPatch) {
  const element = selectedElement.value
  if (element?.type !== 'image') return
  patch(filterPatch)
}

function setShapeFillColor(color: string) {
  const shape = selectedFillableShape.value
  if (!shape) return
  setShapeColorFill(shape.id, color)
}

function setShapeStroke(color: string) {
  const element = selectedElement.value
  if (!element) return

  if (isFillableShapeElement(element) && hasPaint(color) && element.strokeWidth <= 0) {
    patch({ stroke: color, strokeWidth: DEFAULT_STROKE_WIDTH })
    return
  }

  patch({ stroke: color })
}

function openShapeImagePicker() {
  shapeImageInput.value?.click()
}

async function handleShapeImageChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''

  const shape = selectedFillableShape.value
  if (!file || !shape) return

  await applyImageFileToShape(shape.id, file, { inputMethod: 'shape_inspector' })
}

function removeShapeImage() {
  const shape = selectedFillableShape.value
  if (!shape) return
  clearShapeImageFill(shape.id)
}

function patchShapeFillImage(filterPatch: ImageFilterPatch) {
  const shape = selectedFillableShape.value
  if (!shape) return
  updateShapeFillImage(shape.id, filterPatch)
}

// On paper, "Fill" and "Fit" don't crop anything, so they say what they do.
function fitHint(action: 'fill' | 'fit') {
  return selectedElement.value?.type === 'pattern'
    ? t(`editor.actions.${action}PaperHint`)
    : undefined
}

function strokeLabel(element: ZineElement) {
  return isFillableShapeElement(element)
    ? { label: t('editor.inspector.border'), group: t('editor.inspector.borderLabel') }
    : {
        label: t('editor.inspector.color'),
        group: t(
          element.type === 'line'
            ? 'editor.inspector.lineColorLabel'
            : 'editor.inspector.patternColorLabel'
        ),
      }
}
</script>

<template>
  <section
    class="insp"
    :class="{
      'is-dense': selectedElement && selectedElement.type !== 'image',
      'is-page-tab': !selectedElement && inspectorTab === 'page',
    }"
  >
    <template v-if="!selectedElement">
      <div
        class="ed-segment inspector-tabs"
        role="tablist"
        :aria-label="t('editor.inspector.tabsLabel')"
        @keydown="handleTablistKeydown"
      >
        <button
          :id="pageTabId"
          ref="pageTabRef"
          type="button"
          role="tab"
          class="ed-segment-item"
          :class="{ 'is-active': inspectorTab === 'page' }"
          :aria-selected="inspectorTab === 'page'"
          :aria-controls="pagePanelId"
          :tabindex="inspectorTab === 'page' ? 0 : -1"
          @click="inspectorTab = 'page'"
        >
          {{ t('editor.inspector.tabPage') }}
        </button>
        <button
          :id="layoutsTabId"
          ref="layoutsTabRef"
          type="button"
          role="tab"
          class="ed-segment-item"
          :class="{ 'is-active': inspectorTab === 'layouts' }"
          :aria-selected="inspectorTab === 'layouts'"
          :aria-controls="layoutsPanelId"
          :tabindex="inspectorTab === 'layouts' ? 0 : -1"
          @click="inspectorTab = 'layouts'"
        >
          {{ t('editor.inspector.tabLayouts') }}
        </button>
      </div>

      <div
        v-if="inspectorTab === 'page'"
        :id="pagePanelId"
        role="tabpanel"
        :aria-labelledby="pageTabId"
        class="tab-panel is-page"
      >
        <PageBackgroundPanel />

        <section
          v-if="showTemplatePromo"
          class="templates-promo"
          data-testid="inspector-templates-card"
        >
          <h3 class="promo-title">
            <Icon name="i-lucide-sparkles" class="promo-icon" aria-hidden="true" />
            {{ t('editor.starters.title') }}
          </h3>
          <p class="promo-body">
            {{ t('editor.starters.cardDescription') }}
          </p>
          <button type="button" class="ed-btn-line promo-btn" @click="openTemplatesModal">
            {{ t('editor.starters.exploreCount', { count: ZINE_TEMPLATES.length }) }}
            <Icon name="i-lucide-arrow-right" aria-hidden="true" />
          </button>
        </section>

        <p class="note">
          {{ t('editor.inspector.empty') }}
        </p>
      </div>

      <div
        v-else
        :id="layoutsPanelId"
        role="tabpanel"
        :aria-labelledby="layoutsTabId"
        class="tab-panel"
      >
        <PageLayoutPicker @applied="emit('layout-applied')" />
      </div>
    </template>

    <template v-else>
      <div
        class="breadcrumb-bar"
        :class="{ 'is-editing-text': isEditingSelectedText }"
        data-testid="inspector-breadcrumb"
      >
        <button
          type="button"
          class="breadcrumb-back"
          data-text-edit-commit
          :aria-label="t('editor.inspector.backToPage', { page: pagePlace(state.selectedPageId) })"
          @click="returnToPage"
        >
          <Icon name="i-lucide-arrow-left" class="breadcrumb-arrow" aria-hidden="true" />
          <span class="breadcrumb-page">{{ pageLabel(state.selectedPageId) }}</span>
          <Icon name="i-lucide-chevron-right" class="breadcrumb-sep" aria-hidden="true" />
          <span class="breadcrumb-current">{{ selectedElementLabel }}</span>
        </button>
        <kbd v-if="!isEditingSelectedText" class="breadcrumb-esc">Esc</kbd>
      </div>

      <template v-if="selectedElement.type === 'image'">
        <p class="file">
          <span class="file-name">{{
            selectedElement.fileName || t('editor.inspector.image')
          }}</span>
          <span class="file-size">
            · {{ selectedElement.naturalWidth }} × {{ selectedElement.naturalHeight }} px</span
          >
        </p>

        <ImageFilterPicker
          :filter="selectedElement.filter"
          :risograph-color="selectedElement.risographColor"
          @update="setImageFilter"
        />
      </template>

      <template v-else-if="selectedElement.type === 'text'">
        <div class="group">
          <span class="group-label">
            {{
              isEditingSelectedText
                ? t('editor.inspector.fontCurated', { count: FONT_OPTIONS.length })
                : t('editor.inspector.font')
            }}
          </span>
          <FontPicker :label="t('editor.inspector.font')" :element="selectedElement" />
        </div>

        <div v-if="!isEditingSelectedText" class="row">
          <span class="row-label">{{ t('editor.inspector.size') }}</span>
          <div class="stepper">
            <button
              type="button"
              class="stepper-btn"
              :aria-label="t('editor.inspector.decreaseSize')"
              :title="t('editor.inspector.decreaseSize')"
              :disabled="fontSizePt(selectedElement) <= round1(unitsToPt(MIN_FONT_SIZE))"
              @click="stepFontSize(-1)"
            >
              <Icon name="i-lucide-minus" aria-hidden="true" />
            </button>
            <label class="stepper-field">
              <span class="sr-only">{{ t('editor.inspector.size') }}</span>
              <input
                type="number"
                inputmode="decimal"
                step="0.5"
                :min="round1(unitsToPt(MIN_FONT_SIZE))"
                :max="round1(unitsToPt(MAX_FONT_SIZE))"
                :value="fontSizePt(selectedElement)"
                @change="setFontSize"
              />
              <span>pt</span>
            </label>
            <button
              type="button"
              class="stepper-btn"
              :aria-label="t('editor.inspector.increaseSize')"
              :title="t('editor.inspector.increaseSize')"
              :disabled="fontSizePt(selectedElement) >= round1(unitsToPt(MAX_FONT_SIZE))"
              @click="stepFontSize(1)"
            >
              <Icon name="i-lucide-plus" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          v-if="!isEditingSelectedText && !isBundledFont(selectedElement.fontFamily)"
          class="row"
        >
          <span class="row-label">{{ t('editor.inspector.style') }}</span>
          <div class="ed-choice switch" role="radiogroup" :aria-label="t('editor.inspector.style')">
            <label
              v-for="style in styleItems"
              :key="style"
              class="ed-choice-item switch-item is-text"
              :class="[`is-style-${style}`, { 'is-active': selectedElement.fontStyle === style }]"
              :title="t(`editor.inspector.styles.${style}`)"
            >
              <input
                type="radio"
                class="sr-only"
                :name="`${groupId}-style`"
                :aria-label="t(`editor.inspector.styles.${style}`)"
                :checked="selectedElement.fontStyle === style"
                @change="patch({ fontStyle: style })"
              />
              <span>{{ t(`editor.inspector.styles.${style}`) }}</span>
            </label>
          </div>
        </div>

        <div v-if="!isEditingSelectedText" class="row">
          <span class="row-label">{{ t('editor.inspector.align') }}</span>
          <div
            class="ed-choice switch"
            role="radiogroup"
            :aria-label="t('editor.inspector.alignLabel')"
          >
            <label
              v-for="item in textAlignItems"
              :key="item.value"
              class="ed-choice-item switch-item"
              :class="{ 'is-active': selectedElement.align === item.value }"
              :title="t(`editor.inspector.${item.label}`)"
            >
              <input
                type="radio"
                class="sr-only"
                :name="`${groupId}-align`"
                :aria-label="t(`editor.inspector.${item.label}`)"
                :checked="selectedElement.align === item.value"
                @change="patch({ align: item.value })"
              />
              <Icon :name="item.icon" aria-hidden="true" />
            </label>
          </div>
        </div>

        <ColorPicker
          :stacked="isEditingSelectedText"
          :label="
            t(isEditingSelectedText ? 'editor.inspector.colorLabel' : 'editor.inspector.color')
          "
          :group-label="t('editor.inspector.colorLabel')"
          :model-value="selectedElement.fill"
          @update:model-value="patch({ fill: $event })"
        />
      </template>

      <template v-else>
        <div v-if="selectedElement.type === 'pattern'" class="row">
          <span class="row-label">{{ t('editor.inspector.paper') }}</span>
          <div
            class="ed-choice switch"
            role="radiogroup"
            :aria-label="t('editor.inspector.paperLabel')"
          >
            <label
              v-for="item in patternItems"
              :key="item.value"
              class="ed-choice-item switch-item"
              :class="{ 'is-active': selectedElement.pattern === item.value }"
              :title="t(`editor.inspector.patterns.${item.value}`)"
            >
              <input
                type="radio"
                class="sr-only"
                :name="`${groupId}-pattern`"
                :aria-label="t(`editor.inspector.patterns.${item.value}`)"
                :checked="selectedElement.pattern === item.value"
                @change="setPattern(item.value)"
              />
              <Icon :name="item.icon" aria-hidden="true" />
            </label>
          </div>
        </div>

        <!-- A shape can drop its fill or its border, not both: it would vanish from the page. -->
        <div v-if="selectedFillableShape" class="group">
          <ColorPicker
            stacked
            :label="t('editor.inspector.fill')"
            :group-label="t('editor.inspector.fillLabel')"
            :none-label="t('editor.inspector.noFill')"
            :none-disabled="!hasPaint(selectedFillableShape.stroke)"
            :model-value="selectedFillableShape.fillImage ? '' : selectedFillableShape.fill"
            @update:model-value="setShapeFillColor"
          />

          <input
            ref="shapeImageInput"
            type="file"
            accept="image/*,.heic,.heif"
            class="hidden"
            @change="handleShapeImageChange"
          />

          <div v-if="selectedFillableShape.fillImage" class="fill-image">
            <div class="fill-image-card">
              <img
                :src="selectedFillableShape.fillImage.src"
                :alt="selectedFillableShape.fillImage.fileName || t('editor.inspector.image')"
                class="fill-image-thumb"
              />
              <div class="fill-image-meta">
                <span class="file-name">
                  {{ selectedFillableShape.fillImage.fileName || t('editor.inspector.image') }}
                </span>
                <span class="file-size">
                  {{ selectedFillableShape.fillImage.naturalWidth }} ×
                  {{ selectedFillableShape.fillImage.naturalHeight }} px
                </span>
              </div>
            </div>
            <div class="fill-image-actions">
              <button type="button" class="ed-btn-line" @click="openShapeImagePicker">
                <Icon name="i-lucide-image-plus" aria-hidden="true" />
                {{ t('editor.inspector.replaceImage') }}
              </button>
              <button
                type="button"
                class="ed-btn-line is-danger is-icon"
                :aria-label="t('editor.inspector.removeImage')"
                :title="t('editor.inspector.removeImage')"
                @click="removeShapeImage"
              >
                <Icon name="i-lucide-x" aria-hidden="true" />
              </button>
            </div>
          </div>

          <button
            v-else
            type="button"
            class="ed-btn-line fill-image-trigger"
            @click="openShapeImagePicker"
          >
            <Icon name="i-lucide-image-plus" aria-hidden="true" />
            {{ t('editor.inspector.fillWithImage') }}
          </button>
        </div>

        <ImageFilterPicker
          v-if="selectedFillableShape?.fillImage"
          :filter="selectedFillableShape.fillImage.filter"
          :risograph-color="selectedFillableShape.fillImage.risographColor"
          @update="patchShapeFillImage"
        />

        <ColorPicker
          stacked
          :label="strokeLabel(selectedElement).label"
          :group-label="strokeLabel(selectedElement).group"
          :none-label="selectedFillableShape ? t('editor.inspector.noBorder') : undefined"
          :none-disabled="Boolean(selectedFillableShape && !hasShapeFill(selectedFillableShape))"
          :model-value="selectedElement.stroke"
          @update:model-value="setShapeStroke"
        />

        <div class="pair">
          <label class="ed-field">
            <span class="ed-field-label">{{
              t(
                selectedElement.type === 'pattern' && selectedElement.pattern === 'dot-grid'
                  ? 'editor.inspector.dotSize'
                  : 'editor.inspector.thickness'
              )
            }}</span>
            <span class="ed-field-value">
              <input
                type="number"
                inputmode="decimal"
                step="0.1"
                :min="MIN_STROKE_MM"
                :max="MAX_STROKE_MM"
                :value="strokeMm(selectedElement)"
                @change="setStrokeWidth"
              />
              <span>mm</span>
            </span>
          </label>

          <label v-if="selectedElement.type === 'line'" class="ed-field">
            <span class="ed-field-label">{{ t('editor.inspector.style') }}</span>
            <span class="ed-field-value">
              <select :value="lineStyle(selectedElement)" @change="setLineStyle">
                <option v-for="style in lineStyleItems" :key="style" :value="style">
                  {{ t(`editor.inspector.lineStyles.${style}`) }}
                </option>
              </select>
            </span>
          </label>

          <label v-else-if="selectedElement.type === 'pattern'" class="ed-field">
            <span class="ed-field-label">{{ t('editor.inspector.spacing') }}</span>
            <span class="ed-field-value">
              <input
                type="number"
                inputmode="decimal"
                step="0.5"
                :min="round1(unitsToMm(MIN_PATTERN_SPACING))"
                :max="MAX_SPACING_MM"
                :value="spacingMm(selectedElement)"
                @change="setSpacing"
              />
              <span>mm</span>
            </span>
          </label>
        </div>
      </template>

      <template v-if="!isEditingSelectedText">
        <!-- Right under the header for a photo; under its own settings for paper. -->
        <div v-if="canFitToPage(selectedElement)" class="group">
          <h3 class="group-label">
            {{ t('editor.inspector.fitToPage') }}
          </h3>
          <div class="fit">
            <button type="button" class="fit-action" :title="fitHint('fill')" @click="coverPage">
              <Icon name="i-lucide-expand" aria-hidden="true" />
              {{ t('editor.actions.fill') }}
            </button>
            <button type="button" class="fit-action" :title="fitHint('fit')" @click="containPage">
              <Icon name="i-lucide-scan" aria-hidden="true" />
              {{ t('editor.actions.fit') }}
            </button>
          </div>
        </div>

        <!-- Images, shapes and patterns show their sliders up front; text keeps them under
           "Exact measurements". -->
        <ElementTransformSliders
          v-if="selectedElement.type !== 'text'"
          :opacity="selectedElement.opacity"
          :rotation="selectedElement.rotation"
          @update:opacity="patch({ opacity: $event })"
          @update:rotation="patch({ rotation: $event })"
        />

        <!-- Always shown, so the panel doesn't jump when a page-sized element is nudged and
           snapped back; a row that can't move its element is disabled. -->
        <div class="group">
          <h3 class="group-label">
            {{ t('editor.inspector.position') }}
          </h3>

          <div class="row">
            <span class="row-label">{{ t('editor.inspector.horizontal') }}</span>
            <div
              class="ed-choice switch"
              role="group"
              :aria-label="t('editor.inspector.horizontalLabel')"
            >
              <button
                v-for="item in horizontalAlignItems"
                :key="item.value"
                type="button"
                class="ed-choice-item switch-item"
                :class="{ 'is-active': isHorizontallyAligned(item.value) }"
                :aria-pressed="isHorizontallyAligned(item.value)"
                :aria-label="t(`editor.inspector.${item.label}`)"
                :title="t(`editor.inspector.${item.label}`)"
                :disabled="!canAlignHorizontal()"
                @click="alignHorizontal(item.value)"
              >
                <Icon :name="item.icon" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div class="row">
            <span class="row-label">{{ t('editor.inspector.vertical') }}</span>
            <div
              class="ed-choice switch"
              role="group"
              :aria-label="t('editor.inspector.verticalLabel')"
            >
              <button
                v-for="item in verticalAlignItems"
                :key="item.value"
                type="button"
                class="ed-choice-item switch-item"
                :class="{ 'is-active': isVerticallyAligned(item.value) }"
                :aria-pressed="isVerticallyAligned(item.value)"
                :aria-label="t(`editor.inspector.${item.label}`)"
                :title="t(`editor.inspector.${item.label}`)"
                :disabled="!canAlignVertical()"
                @click="alignVertical(item.value)"
              >
                <Icon :name="item.icon" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <div class="order">
          <button type="button" class="ed-btn-line" @click="bringForward">
            <Icon name="i-lucide-bring-to-front" aria-hidden="true" />
            {{ t('editor.actions.forward') }}
          </button>
          <button type="button" class="ed-btn-line" @click="sendBackward">
            <Icon name="i-lucide-send-to-back" aria-hidden="true" />
            {{ t('editor.actions.backward') }}
          </button>
          <button
            v-if="selectedElement.type !== 'image'"
            type="button"
            class="ed-btn-line is-danger is-icon"
            :aria-label="t('editor.actions.delete')"
            :title="t('editor.actions.delete')"
            @click="removeSelected('inspector')"
          >
            <Icon name="i-lucide-trash-2" aria-hidden="true" />
          </button>
        </div>

        <div class="measures">
          <button
            type="button"
            class="measures-toggle"
            :aria-expanded="measuresOpen"
            :aria-controls="measuresId"
            @click="measuresOpen = !measuresOpen"
          >
            <span class="measures-title">
              <Icon
                name="i-lucide-chevron-right"
                :class="{ 'is-open': measuresOpen }"
                aria-hidden="true"
              />
              {{ t('editor.inspector.measures') }}
            </span>
            <span class="measures-summary">{{ sizeLabel }}</span>
          </button>

          <div v-if="measuresOpen" :id="measuresId" class="measures-body">
            <div class="pair is-grid">
              <label v-for="field in visibleMeasureFields" :key="field.key" class="ed-field">
                <span class="ed-field-label">{{ measureLabel(field.key) }}</span>
                <span class="ed-field-value">
                  <input
                    type="number"
                    inputmode="decimal"
                    step="1"
                    :value="measureMm(field.key)"
                    @change="setMeasure(field, $event)"
                  />
                  <span>mm</span>
                </span>
              </label>
            </div>

            <ElementTransformSliders
              v-if="selectedElement.type === 'text'"
              :opacity="selectedElement.opacity"
              :rotation="selectedElement.rotation"
              @update:opacity="patch({ opacity: $event })"
              @update:rotation="patch({ rotation: $event })"
            />
          </div>
        </div>
      </template>
    </template>
  </section>
</template>

<style scoped>
.insp {
  display: flex;
  flex-direction: column;
  gap: 18px;
  color: var(--mc-ink);
}

.insp.is-page-tab {
  min-height: 100%;
}

/* The text and shape panels are denser than the image one. */
.insp.is-dense {
  gap: 14px;
}

.inspector-tabs {
  flex: none;
}

.tab-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.tab-panel.is-page {
  flex: 1;
}

.templates-promo {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border: 1px solid var(--mc-line);
  border-radius: 8px;
  background: var(--mc-surface);
}

.promo-title {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 0;
  color: var(--mc-ink);
  font-family: var(--mc-font-display);
  font-size: 14.5px;
  font-weight: 700;
  letter-spacing: -0.01em;
  line-height: 18px;
}

.promo-icon {
  flex: none;
  width: 15px;
  height: 15px;
  color: var(--mc-accent);
}

.promo-body {
  margin: 0;
  color: var(--mc-muted);
  font-size: 12px;
  line-height: 1.45;
}

.promo-btn {
  width: 100%;
  margin-top: 2px;
}

.note {
  margin: auto 0 0;
  padding: 12px 2px 0;
  color: var(--mc-muted);
  font-size: 12px;
  line-height: 1.45;
}

.breadcrumb-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 8px 4px 4px;
  border: 1px solid var(--mc-line);
  border-radius: 6px;
  background: var(--mc-surface);
  transition:
    border-color 160ms ease,
    background 160ms ease;
}

.breadcrumb-bar.is-editing-text {
  border-color: var(--mc-accent);
  background: #fffaf7;
}

.breadcrumb-back {
  display: inline-flex;
  min-width: 0;
  flex: 1;
  align-items: center;
  gap: 5px;
  padding: 4px 6px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--mc-ink);
  font-size: 12.5px;
  font-weight: 600;
  line-height: 16px;
  text-align: left;
  transition: background 140ms ease;
}

.breadcrumb-back:hover {
  background: rgb(21 23 22 / 6%);
}

.breadcrumb-arrow {
  flex: none;
  width: 14px;
  height: 14px;
  color: var(--mc-muted);
}

.breadcrumb-page {
  min-width: 0;
  overflow: hidden;
  color: var(--mc-ink);
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.breadcrumb-sep {
  flex: none;
  width: 13px;
  height: 13px;
  color: var(--mc-muted);
}

.breadcrumb-current {
  flex: none;
  color: var(--mc-accent-hover);
  font-weight: 700;
  white-space: nowrap;
}

.breadcrumb-esc {
  flex: none;
  padding: 2px 5px;
  border-radius: 3px;
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  font-weight: 500;
  line-height: 14px;
}

.file {
  display: flex;
  min-width: 0;
  margin: 0;
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 11.5px;
  line-height: 14px;
  white-space: pre;
}

.file-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.file-size {
  flex: none;
}

.group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.group-label {
  margin: 0;
  color: var(--mc-muted);
  font-size: 12px;
  font-weight: 600;
  line-height: 16px;
}

.fit {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.fit-action {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 10px 6px;
  border: 1px solid var(--mc-line);
  border-radius: 4px;
  background: var(--mc-bg);
  color: var(--mc-ink);
  font-size: 12.5px;
  font-weight: 600;
  line-height: 16px;
  transition:
    border-color 160ms ease,
    background 160ms ease;
}

.fit-action:hover {
  border-color: var(--mc-ink);
  background: var(--mc-surface);
}

.fit-action .iconify {
  width: 17px;
  height: 17px;
}

/* Order and delete */

.order {
  display: flex;
  gap: 8px;
}

.order .ed-btn-line {
  flex: 1 1 0;
}

.order .ed-btn-line.is-icon {
  flex: none;
  width: 38px;
}

/* Size stepper */

.stepper {
  display: flex;
  flex: 1;
  height: 36px;
  border: 1px solid var(--mc-line);
  border-radius: 4px;
  overflow: hidden;
  background: var(--mc-bg);
}

.stepper-btn {
  display: grid;
  flex: none;
  width: 34px;
  place-items: center;
  border: 0;
  background: transparent;
  color: var(--mc-ink);
  transition: background 140ms ease;
}

.stepper-btn:hover:not(:disabled) {
  background: var(--mc-surface);
}

.stepper-btn:disabled {
  opacity: 0.35;
}

.stepper-btn .iconify {
  width: 14px;
  height: 14px;
}

.stepper-field {
  display: flex;
  min-width: 0;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 3px;
  border-inline: 1px solid var(--mc-line);
  color: var(--mc-ink);
  font-family: var(--mc-font-mono);
  font-size: 13px;
  font-weight: 500;
}

.stepper-field input {
  width: 64px;
  padding: 0;
  border: 0;
  background: transparent;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.stepper-field input:focus {
  outline: none;
}

.stepper-field:has(input:focus-visible) {
  outline: 2px solid var(--ed-focus);
  outline-offset: -2px;
}

/* Two fields side by side */

.pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

/* Label + control rows */

.row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.row-label {
  flex: none;
  min-width: 64px;
  color: var(--mc-muted);
  font-size: 12.5px;
  font-weight: 600;
}

.switch {
  flex: 1;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  height: 36px;
}

.switch-item .iconify {
  width: 16px;
  height: 16px;
}

.switch-item.is-text {
  padding: 0 4px;
}

.switch-item.is-style-normal {
  font-weight: 500;
}

.switch-item.is-style-bold {
  font-weight: 700;
}

.switch-item.is-style-italic {
  font-style: italic;
  font-weight: 500;
}

/* Image fill */

.fill-image {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.fill-image-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px;
  border: 1px solid var(--mc-line);
  border-radius: 6px;
  background: var(--mc-surface);
}

.fill-image-thumb {
  flex: none;
  width: 36px;
  height: 36px;
  border: 1px solid var(--mc-line);
  border-radius: 4px;
  object-fit: cover;
}

.fill-image-meta {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 11px;
  line-height: 1.25;
}

.fill-image-actions {
  display: flex;
  gap: 8px;
}

.fill-image-actions .ed-btn-line {
  flex: 1 1 0;
}

.fill-image-actions .ed-btn-line.is-icon {
  flex: none;
  width: 38px;
}

.fill-image-trigger {
  width: 100%;
}

/* Medidas exactas */

.measures {
  border-block: 1px solid var(--mc-line);
}

.measures-toggle {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 11px 0;
  border: 0;
  background: transparent;
  color: var(--mc-ink);
}

.measures-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 600;
  line-height: 16px;
}

.measures-title .iconify {
  width: 15px;
  height: 15px;
  color: var(--mc-muted);
  transition: transform 160ms ease;
}

.measures-title .iconify.is-open {
  transform: rotate(90deg);
}

.measures-summary {
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  line-height: 14px;
}

.measures-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 4px 0 14px;
}
</style>
