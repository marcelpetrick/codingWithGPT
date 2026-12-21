<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  shallowReactive,
  useId,
  watch,
} from 'vue'
import type { CSSProperties } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import 'konva/lib/shapes/Image'
import 'konva/lib/shapes/Rect'
import 'konva/lib/shapes/Text'
import 'konva/lib/shapes/Transformer'
import {
  Group as VGroup,
  Image as VImage,
  Layer as VLayer,
  Rect as VRect,
  Shape as VShape,
  Stage as VStage,
  Text as VText,
  Transformer as VTransformer,
} from 'vue-konva/core'
import type { Node as KonvaNode } from 'konva/lib/Node'
import type { Stage as KonvaStage } from 'konva/lib/Stage'
import type { Rect as KonvaRect } from 'konva/lib/shapes/Rect'
import type { Box, Transformer as KonvaTransformer } from 'konva/lib/shapes/Transformer'
import {
  getElementImageSrc,
  isFillableShapeElement,
  type FillableShapeElement,
  type ImageElement,
  type PageId,
  type TextElement,
  type ZineElement,
} from '~/types/zine'
import { useZineStore } from '~/composables/use_zine_store'
import { useZineImageImport } from '~/composables/use_zine_image_import'
import { useZineDragState } from '~/composables/use_zine_drag_state'
import { useZineEditorView } from '~/composables/use_zine_editor_view'
import { canFitToPage, useZineElementActions } from '~/composables/use_zine_element_actions'
import { useTrackedZinePageSelection } from '~/composables/use_tracked_zine_page_selection'
import { isLayoutDrag, usePageLayouts, type LayoutDropTarget } from '~/composables/use_page_layouts'
import { useZinePageLabels } from '~/composables/use_zine_page_labels'
import {
  PAGE_H,
  PAGE_W,
  SAFE_MARGIN,
  clampToPage,
  formatElementSize,
  getPageSide,
  getRotatedBounds,
  mmToUnits,
} from '~/utils/zine_layout'
import {
  circleNodeConfig,
  findFillableShapeAtPoint,
  lineNodeConfig,
  patternNodeConfig,
  rectNodeConfig,
} from '~/utils/zine_shapes'
import { fitTextHeight } from '~/utils/fit_text_height'
import { pageBackgroundRectConfig, pageTextureRectConfig } from '~/utils/page_background'
import {
  ensureZineFontsLoaded,
  getFontCssStack,
  getNonAsciiSignature,
  isWebFont,
} from '~/utils/zine_fonts'
import { isFileDrag } from '~/utils/drag'
import { loadCachedHtmlImage } from '~/utils/zine_image_cache'
import { getFilteredImageSource } from '~/utils/image_filters'
import ZinePageRender from '~/components/zine/zine_page_render.vue'
import Icon from '~/components/ui/icon.vue'

type KonvaEvent = {
  target: KonvaNode
  cancelBubble: boolean
}

type TextEditOptions = {
  selectAll?: boolean
}

type Box2d = {
  x: number
  y: number
  width: number
  height: number
  rotation: number
}

const props = defineProps<{
  // Show the facing page beside the active one ("Doble").
  spread?: boolean
  // Mobile: larger handles, and the context bar replaces the floating toolbar.
  compact?: boolean
  showIntro: boolean
}>()

const emit = defineEmits<{
  'request-upload': []
  'start-blank': []
  'open-templates': []
  'open-file': []
}>()

const PAGE_RATIO = PAGE_H / PAGE_W
const MIN_PAGE_WIDTH = 180
const MAX_PAGE_WIDTH = 720
const SPREAD_GAP = 2
// The label row under a spread: 22px gap + one 16px line.
const SPREAD_LABELS_HEIGHT = 38
const TOOLBAR_HEIGHT = 40
// Leaves room for the rotation handle between the selection and the toolbar.
const TOOLBAR_GAP = 43
const TAG_GAP = 10
const TAG_HEIGHT = 22
const EDGE = 8
// Shapes and patterns can be small (a 4 mm checkbox), so they are allowed closer to
// nothing than photos and text before a resize stops.
const MIN_SHAPE_BOX_PX = 8
const MIN_SHAPE_SIZE = mmToUnits(1)
// How tall, on screen, a line's box is: Konva won't resize or rotate a box under a
// pixel tall, which is all a thin line's stroke would give it.
const LINE_BAND_PX = 6
// How wide, on screen, the band is that picks up a thin line or an empty frame's edge.
const HIT_BAND_PX = 16
const HIT_BAND_PX_TOUCH = 26

function cssToken(name: string, fallback: string) {
  if (typeof document === 'undefined') return fallback
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback
}

const GUIDE = cssToken('--mc-guide', '#00a3ff')
const ACCENT = cssToken('--mc-accent', '#e8612f')
const ACCENT_HOVER = cssToken('--mc-accent-hover', '#d35223')
const SURFACE = cssToken('--mc-surface', '#f3f4f2')

const {
  state,
  currentPageElements,
  currentPageStyle,
  selectElement,
  updateElement,
  growTextBox,
  deleteElement,
} = useZineStore()

const { processImageFiles, applyImageFileToShape } = useZineImageImport()
const { isDragActive, shapeDropTargetId, isShapeImageDrag, resetDrag } = useZineDragState()
const { isEditingText, facingPageId } = useZineEditorView()
const { coverPage, containPage, bringForward, sendBackward, removeSelected } =
  useZineElementActions()
const { selectTrackedPage } = useTrackedZinePageSelection()
// A layout card can be dropped on the open page, or on the facing one in "Spread".
const { layoutDropPageId, onLayoutDragOver, onLayoutDragLeave, onLayoutDrop } = usePageLayouts()
const { t } = useI18n()
const templatePagesId = useId()
const { pageLabel, pageName } = useZinePageLabels()

const containerRef = ref<HTMLElement | null>(null)
const activePageRef = ref<HTMLElement | null>(null)
const facingPageRef = ref<HTMLElement | null>(null)
const stageRef = ref<{ getNode: () => KonvaStage } | null>(null)
const transformerRef = ref<{ getNode: () => KonvaTransformer } | null>(null)
const toolbarRef = ref<HTMLElement | null>(null)
const size = reactive({ width: 0, height: 0 })
const loadedImages = shallowReactive(new Map<string, HTMLImageElement>())
const failedImages = shallowReactive(new Set<string>())
const editingTextId = ref<string | null>(null)
const editingTextValue = ref('')
const textEditorRef = ref<HTMLTextAreaElement | null>(null)
const isDraggingElement = ref(false)
const isTransforming = ref(false)
// Where the selected node is while it is being dragged or transformed.
const liveBox = ref<Box2d | null>(null)
const toolbarWidth = ref(298)

let resizeObserver: ResizeObserver | null = null
let isMounted = false
let fontLoadVersion = 0
let keepingTextEditOnPointer = false
let editingInitialText = ''
let editingInitialHeight = 0

const selectedId = computed(() => state.value.selectedElementId)
const selectedElement = computed(() =>
  selectedId.value ? (state.value.elements[selectedId.value] ?? null) : null
)
const editingTextElement = computed(() => {
  const element = editingTextId.value ? (state.value.elements[editingTextId.value] ?? null) : null
  return element?.type === 'text' ? element : null
})
const fillableShapesOnPage = computed(() =>
  currentPageElements.value.filter(isFillableShapeElement)
)
const showsShapeDropTargets = computed(() =>
  isShapeImageDrag(fillableShapesOnPage.value.length > 0)
)
const activeImageSources = computed(() => {
  const sources = new Set<string>()
  for (const element of Object.values(state.value.elements)) {
    const src = getElementImageSrc(element)
    if (src) sources.add(src)
  }
  return sources
})

const activePageId = computed(() => state.value.selectedPageId)
const activeSide = computed(() => getPageSide(activePageId.value))
const facingId = computed(() => (props.spread ? facingPageId.value : null))

// ── Geometry ────────────────────────────────────────────────────────────────

// The stage is larger than the page so handles on the page edge stay reachable.
const stagePad = computed(() => (props.compact ? 44 : 40))

const pageWidth = computed(() => {
  const { width, height } = size
  if (!width || !height) return props.compact ? 330 : facingId.value ? 372 : 440

  if (props.compact) {
    // Let the page use the usual handle gutters before shrinking on short screens.
    const gutter = Math.min(56, Math.max(16, height - MIN_PAGE_WIDTH * PAGE_RATIO))
    const fit = Math.min(width - 60, (height - gutter) / PAGE_RATIO)
    return Math.max(1, Math.round(Math.min(fit, MAX_PAGE_WIDTH)))
  }

  const fit = facingId.value
    ? Math.min((width - 102 - SPREAD_GAP) / 2, (height - SPREAD_LABELS_HEIGHT - 128) / PAGE_RATIO)
    : Math.min(width - 96, (height - 105) / PAGE_RATIO)

  return Math.round(Math.max(MIN_PAGE_WIDTH, Math.min(fit, MAX_PAGE_WIDTH)))
})

const pageHeight = computed(() => Math.round(pageWidth.value * PAGE_RATIO))
const scale = computed(() => pageWidth.value / PAGE_W)

// Top-left corner of the active page inside the stage area. The spread is centred.
const pageOrigin = computed(() => {
  const wrapWidth = facingId.value ? pageWidth.value * 2 + SPREAD_GAP : pageWidth.value
  const wrapHeight = pageHeight.value + (facingId.value ? SPREAD_LABELS_HEIGHT : 0)

  return {
    left:
      (size.width - wrapWidth) / 2 +
      (facingId.value && activeSide.value === 'right' ? pageWidth.value + SPREAD_GAP : 0),
    top: (size.height - wrapHeight) / 2,
  }
})

const pageStyle = computed<CSSProperties>(() => ({
  width: `${pageWidth.value}px`,
  height: `${pageHeight.value}px`,
}))

const stageStyle = computed<CSSProperties>(() => ({
  left: `${-stagePad.value}px`,
  top: `${-stagePad.value}px`,
}))

const stageConfig = computed(() => ({
  width: pageWidth.value + stagePad.value * 2,
  height: pageHeight.value + stagePad.value * 2,
}))

const layerConfig = computed(() => ({
  x: stagePad.value,
  y: stagePad.value,
  scaleX: scale.value,
  scaleY: scale.value,
}))

const backgroundConfig = computed(() =>
  pageBackgroundRectConfig(currentPageStyle.value, {
    name: 'page-background',
    listening: true,
  })
)

const textureConfig = computed(() => pageTextureRectConfig(currentPageStyle.value))

const contentConfig = {
  clipX: 0,
  clipY: 0,
  clipWidth: PAGE_W,
  clipHeight: PAGE_H,
}

// "Guías": the 5 mm safe margin.
const safeMarginConfig = {
  x: SAFE_MARGIN,
  y: SAFE_MARGIN,
  width: PAGE_W - SAFE_MARGIN * 2,
  height: PAGE_H - SAFE_MARGIN * 2,
  stroke: 'rgba(0, 163, 255, 0.4)',
  strokeWidth: 1,
  strokeScaleEnabled: false,
  listening: false,
}

// ── Selection chrome: toolbar above, size tag below ─────────────────────────

const selectionBox = computed(() => {
  const element = selectedElement.value
  if (!element || element.pageId !== activePageId.value) return null

  const box = liveBox.value ?? element
  const bounds = getRotatedBounds(box)

  return {
    left: bounds.left * scale.value,
    right: bounds.right * scale.value,
    top: bounds.top * scale.value,
    bottom: bounds.bottom * scale.value,
    label: formatElementSize(element.type, box.width, box.height),
  }
})

const showToolbar = computed(() =>
  Boolean(
    !props.compact &&
    selectionBox.value &&
    !isDraggingElement.value &&
    !isTransforming.value &&
    !editingTextId.value &&
    !isDragActive.value
  )
)

const showSizeTag = computed(() =>
  Boolean(!props.compact && selectionBox.value && !editingTextId.value)
)

const toolbarStyle = computed<CSSProperties>(() => {
  const box = selectionBox.value
  if (!box) return {}

  const origin = pageOrigin.value
  const maxLeft = size.width - EDGE - origin.left - toolbarWidth.value
  const left = Math.max(EDGE - origin.left, Math.min(box.left + 10, maxLeft))
  const top = Math.max(EDGE - origin.top, box.top - TOOLBAR_GAP - TOOLBAR_HEIGHT)

  return {
    left: `${Math.round(left)}px`,
    top: `${Math.round(top)}px`,
  }
})

const sizeTagStyle = computed<CSSProperties>(() => {
  const box = selectionBox.value
  if (!box) return {}

  const maxTop = size.height - EDGE - pageOrigin.value.top - TAG_HEIGHT

  return {
    left: `${Math.round((box.left + box.right) / 2)}px`,
    top: `${Math.round(Math.min(box.bottom + TAG_GAP, maxTop))}px`,
  }
})

// ── Inline text editor ──────────────────────────────────────────────────────

const textEditorStyle = computed<CSSProperties>(() => {
  const element = editingTextElement.value
  if (!element) return {}

  const canvasScale = scale.value

  return {
    left: `${element.x * canvasScale}px`,
    top: `${element.y * canvasScale}px`,
    width: `${Math.max(80, element.width * canvasScale)}px`,
    minHeight: `${Math.max(40, element.height * canvasScale)}px`,
    opacity: element.opacity,
    transform: `rotate(${element.rotation}deg)`,
    transformOrigin: 'top left',
  }
})

const textEditorFontStyle = computed<CSSProperties>(() => {
  const element = editingTextElement.value
  if (!element) return {}

  return {
    color: element.fill,
    fontFamily: getFontCssStack(element.fontFamily),
    fontSize: `${element.fontSize * scale.value}px`,
    fontStyle: element.fontStyle === 'italic' ? 'italic' : 'normal',
    fontWeight: element.fontStyle === 'bold' ? 700 : 400,
    lineHeight: String(element.lineHeight),
    textAlign: element.align,
  }
})

// ── Konva node configs ──────────────────────────────────────────────────────

const CORNER_ANCHORS = ['top-left', 'top-right', 'bottom-left', 'bottom-right']
const SIDE_ANCHORS = ['middle-left', 'middle-right']
const ALL_ANCHORS = [...CORNER_ANCHORS, 'top-center', 'bottom-center', ...SIDE_ANCHORS]

// Text and lines only get longer or shorter; photos keep their proportions; frames and
// patterns stretch freely; a circle keeps round from its corners and turns into an
// ellipse from its sides.
function transformerShape(element: ZineElement | null) {
  switch (element?.type) {
    case 'text':
    case 'line':
      return { keepRatio: false, enabledAnchors: SIDE_ANCHORS }
    case 'rect':
    case 'pattern':
      return { keepRatio: false, enabledAnchors: ALL_ANCHORS }
    case 'circle':
      return { keepRatio: true, enabledAnchors: ALL_ANCHORS }
    default:
      return { keepRatio: true, enabledAnchors: CORNER_ANCHORS }
  }
}

const transformerConfig = computed(() => {
  const element = selectedElement.value
  const anchorSize = props.compact ? 18 : 12
  const isLine = element?.type === 'line'
  // Text and lines are only resized from their sides, so only their width has a floor:
  // a short caption can be shorter than the floor and must still get wider.
  const widthOnly = isLine || element?.type === 'text'
  const minBox = element?.type === 'image' || element?.type === 'text' ? 20 : MIN_SHAPE_BOX_PX

  return {
    rotateEnabled: true,
    rotateAnchorOffset: props.compact ? 30 : 24,
    ...transformerShape(element),
    flipEnabled: false,
    anchorSize,
    anchorCornerRadius: 2,
    borderStroke: GUIDE,
    borderStrokeWidth: 2,
    anchorStroke: GUIDE,
    anchorStrokeWidth: 2,
    anchorFill: '#ffffff',
    // The rotation handle is round, so it does not read as a resize handle.
    anchorStyleFunc: (anchor: KonvaRect) => {
      if (anchor.hasName('rotater')) anchor.cornerRadius(anchorSize / 2)
    },
    boundBoxFunc: (_oldBox: Box, newBox: Box) => {
      if (newBox.width < minBox || (!widthOnly && newBox.height < minBox)) return _oldBox
      return newBox
    },
  }
})

function imageConfig(element: ImageElement) {
  const rawImage = loadedImages.get(element.src)
  const image = rawImage
    ? getFilteredImageSource(rawImage, element.src, element.filter, element.risographColor)
    : undefined

  return {
    id: element.id,
    name: 'zine-element',
    image,
    x: element.x,
    y: element.y,
    width: element.width,
    height: element.height,
    rotation: element.rotation,
    opacity: element.opacity,
    draggable: editingTextId.value !== element.id,
  }
}

function imageFallbackConfig(element: ImageElement) {
  const failed = failedImages.has(element.src)

  return {
    id: element.id,
    name: 'zine-element',
    x: element.x,
    y: element.y,
    width: element.width,
    height: element.height,
    rotation: element.rotation,
    opacity: element.opacity,
    fill: failed ? '#fce7df' : SURFACE,
    stroke: failed ? ACCENT_HOVER : '#6c706d',
    dash: [12, 8],
    draggable: editingTextId.value !== element.id,
  }
}

function textConfig(element: TextElement) {
  const isEditing = editingTextId.value === element.id

  return {
    id: element.id,
    name: 'zine-element',
    x: element.x,
    y: element.y,
    width: element.width,
    height: element.height,
    rotation: element.rotation,
    opacity: element.opacity,
    text: element.text,
    fontFamily: getFontCssStack(element.fontFamily),
    fontSize: element.fontSize,
    fontStyle: element.fontStyle,
    fill: element.fill,
    align: element.align,
    lineHeight: element.lineHeight,
    wrap: 'word',
    visible: !isEditing,
    listening: !isEditing,
    draggable: !isEditing,
  }
}

// Lines and empty frames are picked up by a band wider than their stroke.
const hitBand = computed(() => (props.compact ? HIT_BAND_PX_TOUCH : HIT_BAND_PX) / scale.value)

function interactiveConfig(element: ZineElement) {
  return {
    id: element.id,
    name: 'zine-element',
    draggable: editingTextId.value !== element.id,
  }
}

function shapeFillImageSource(element: FillableShapeElement) {
  const fillImage = element.fillImage
  if (!fillImage) return undefined

  const rawImage = loadedImages.get(fillImage.src)
  if (!rawImage) return undefined

  return getFilteredImageSource(rawImage, fillImage.src, fillImage.filter, fillImage.risographColor)
}

function fillableShapeConfig(element: FillableShapeElement) {
  const fillImageSource = shapeFillImageSource(element)
  const baseConfig =
    element.type === 'rect'
      ? rectNodeConfig(element, fillImageSource)
      : circleNodeConfig(element, fillImageSource)

  const fallbackFill =
    element.fillImage && !fillImageSource
      ? failedImages.has(element.fillImage.src)
        ? '#fce7df'
        : SURFACE
      : baseConfig.fill

  return {
    ...baseConfig,
    fill: fallbackFill,
    ...interactiveConfig(element),
    hitStrokeWidth: Math.max(element.strokeWidth, hitBand.value),
  }
}

function shapeDropHighlightConfig(element: FillableShapeElement) {
  const isHovered = shapeDropTargetId.value === element.id
  const previewShape: FillableShapeElement = {
    ...element,
    fill: isHovered ? 'rgba(232, 97, 47, 0.2)' : 'transparent',
    fillImage: undefined,
    stroke: ACCENT,
    strokeWidth: isHovered ? 3 : 2,
    opacity: 1,
  }
  const baseConfig =
    previewShape.type === 'rect' ? rectNodeConfig(previewShape) : circleNodeConfig(previewShape)

  return {
    ...baseConfig,
    dash: isHovered ? undefined : [8, 6],
    strokeScaleEnabled: false,
    listening: false,
  }
}

function nodeComponent(element: ZineElement) {
  switch (element.type) {
    case 'image':
      return loadedImages.has(element.src) ? VImage : VRect
    case 'text':
      return VText
    case 'rect':
    case 'line':
    case 'circle':
    case 'pattern':
      return VShape
  }
}

function nodeConfig(element: ZineElement) {
  switch (element.type) {
    case 'image':
      return loadedImages.has(element.src) ? imageConfig(element) : imageFallbackConfig(element)
    case 'text':
      return textConfig(element)
    case 'rect':
    case 'circle':
      return fillableShapeConfig(element)
    case 'line':
      return {
        ...lineNodeConfig(element, LINE_BAND_PX / scale.value),
        ...interactiveConfig(element),
        hitStrokeWidth: Math.max(element.strokeWidth, hitBand.value),
      }
    case 'pattern':
      return { ...patternNodeConfig(element), ...interactiveConfig(element) }
  }
}

// ── Pointer handling ────────────────────────────────────────────────────────

function setStageCursor(cursor: string, event?: KonvaEvent) {
  const stage = event?.target.getStage() ?? stageRef.value?.getNode()
  if (!stage) return
  stage.container().style.cursor = cursor
}

function resetStageCursor(event?: KonvaEvent) {
  setStageCursor('', event)
}

function handleCanvasMouseLeave() {
  if (!isDraggingElement.value) {
    resetStageCursor()
  }
}

// The band over the facing page also switches pages.
let showsHintCursor = false

function handleStageMouseMove(event: KonvaEvent) {
  const stage = event.target.getStage()
  if (!stage || isDraggingElement.value || isTransforming.value) return

  if (event.target === stage && isOverFacingPage(stage)) {
    showsHintCursor = true
    setStageCursor('pointer', event)
  } else if (showsHintCursor) {
    showsHintCursor = false
    resetStageCursor(event)
  }
}

// The stage overhangs the facing page by its padding; a press there is meant
// for the facing page.
function isOverFacingPage(stage: KonvaStage) {
  const pointer = stage.getPointerPosition()
  if (!pointer || !facingId.value) return false

  const x = pointer.x - stagePad.value
  const y = pointer.y - stagePad.value
  if (y < 0 || y > pageHeight.value) return false

  return activeSide.value === 'left' ? x > pageWidth.value : x < 0
}

function handleStagePointer(event: KonvaEvent) {
  const stage = event.target.getStage()
  const clickedTransformer = event.target.getParent()?.className === 'Transformer'

  if (clickedTransformer || !stage) return

  if (event.target === stage) {
    resetStageCursor(event)
    if (isOverFacingPage(stage)) {
      selectFacingPage()
      return
    }
    selectElement(null)
    return
  }

  if (event.target.name() === 'page-background') {
    resetStageCursor(event)
    selectElement(null)
  }
}

function selectFacingPage() {
  if (!facingId.value) return
  selectTrackedPage(facingId.value, { input_method: 'facing_page' })
}

function pagePointFromDragEvent(event: DragEvent) {
  const rect = activePageRef.value?.getBoundingClientRect()
  if (!rect || rect.width <= 0 || rect.height <= 0) return null

  const x = ((event.clientX - rect.left) / rect.width) * PAGE_W
  const y = ((event.clientY - rect.top) / rect.height) * PAGE_H
  if (x < 0 || x > PAGE_W || y < 0 || y > PAGE_H) return null

  return { x, y }
}

function handleCanvasDragOver(event: DragEvent) {
  if (!isFileDrag(event)) return
  event.preventDefault()

  if (!showsShapeDropTargets.value) {
    shapeDropTargetId.value = null
    return
  }

  const point = pagePointFromDragEvent(event)
  const target = point
    ? findFillableShapeAtPoint(currentPageElements.value, point.x, point.y)
    : null
  shapeDropTargetId.value = target?.id ?? null
}

function handleCanvasDragLeave(event: DragEvent) {
  if (!isFileDrag(event)) return
  if (containerRef.value?.contains(event.relatedTarget as Node | null)) return
  shapeDropTargetId.value = null
}

function handleCanvasDrop(event: DragEvent) {
  if (!isFileDrag(event)) return
  event.preventDefault()
  event.stopPropagation()

  const files = Array.from(event.dataTransfer?.files ?? [])
  const point = files.length === 1 ? pagePointFromDragEvent(event) : null
  const targetShape = point
    ? findFillableShapeAtPoint(currentPageElements.value, point.x, point.y)
    : null

  resetDrag()

  if (targetShape && files.length === 1) {
    void applyImageFileToShape(targetShape.id, files[0], { inputMethod: 'drag_drop' })
    return
  }

  void processImageFiles(files, { inputMethod: 'drag_drop', dropTarget: 'canvas' })
}

// The stage overhangs the open page by its padding, over the facing page and the
// canvas around it. A layout dragged over the stage goes where the pointer is: on one
// of the two pages, or nowhere.
function layoutDropAt(event: DragEvent): { pageId: PageId; dropTarget: LayoutDropTarget } | null {
  const isUnder = (element: HTMLElement | null) => {
    const rect = element?.getBoundingClientRect()
    return Boolean(
      rect &&
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom
    )
  }

  if (isUnder(activePageRef.value)) return { pageId: activePageId.value, dropTarget: 'canvas' }
  if (facingId.value && isUnder(facingPageRef.value)) {
    return { pageId: facingId.value, dropTarget: 'facing_page' }
  }
  return null
}

function handleStageAreaDragOver(event: DragEvent) {
  if (!isLayoutDrag(event)) return

  const target = layoutDropAt(event)
  if (target) {
    onLayoutDragOver(event, target.pageId)
  } else {
    layoutDropPageId.value = null
  }
}

function handleStageAreaDragLeave() {
  if (layoutDropPageId.value) {
    layoutDropPageId.value = null
  }
}

function handleStageAreaDrop(event: DragEvent) {
  const target = isLayoutDrag(event) ? layoutDropAt(event) : null
  if (target) onLayoutDrop(event, target.pageId, target.dropTarget)
}

function handleElementPointer(element: ZineElement, event: KonvaEvent) {
  event.cancelBubble = true
  if (editingTextId.value !== element.id) {
    setStageCursor('grab', event)
  }
  selectElement(element.id)
}

function handleElementPointerEnter(element: ZineElement, event: KonvaEvent) {
  if (editingTextId.value !== element.id) {
    setStageCursor('grab', event)
  }
}

function handleElementPointerLeave(event: KonvaEvent) {
  if (!isDraggingElement.value) {
    resetStageCursor(event)
  }
}

// A line's node is a few pixels tall so it can be handled, but the line has no height.
function readLiveBox(element: ZineElement, node: KonvaNode): Box2d {
  return {
    x: node.x(),
    y: node.y(),
    width: node.width() * node.scaleX(),
    height: element.type === 'line' ? 0 : node.height() * node.scaleY(),
    rotation: node.rotation(),
  }
}

function handleDragStart(event: KonvaEvent) {
  isDraggingElement.value = true
  setStageCursor('grabbing', event)
}

function handleDragMove(element: ZineElement, event: KonvaEvent) {
  liveBox.value = readLiveBox(element, event.target)
}

function handleDragEnd(element: ZineElement, event: KonvaEvent) {
  const node = event.target
  updateElement(element.id, {
    x: clampToPage(node.x(), PAGE_W),
    y: clampToPage(node.y(), PAGE_H),
  })
  isDraggingElement.value = false
  liveBox.value = null
  setStageCursor('grab', event)
}

function handleTransformStart() {
  isTransforming.value = true
}

// Shapes and patterns are resized as they are dragged, not scaled: a frame keeps its
// stroke and a pattern its spacing, instead of stretching until the handle is let go.
function applyLiveResize(element: ZineElement, node: KonvaNode) {
  const scaleX = node.scaleX()
  const scaleY = node.scaleY()

  node.width(Math.max(MIN_SHAPE_SIZE, node.width() * scaleX))

  // A line keeps its band; only its length changes.
  if (element.type !== 'line') {
    node.height(Math.max(MIN_SHAPE_SIZE, node.height() * scaleY))
  }

  node.scaleX(1)
  node.scaleY(1)
}

function handleTransform(element: ZineElement, event: KonvaEvent) {
  if (element.type !== 'image' && element.type !== 'text') {
    applyLiveResize(element, event.target)
  }

  liveBox.value = readLiveBox(element, event.target)
}

function handleTransformEnd(element: ZineElement, event: KonvaEvent) {
  const node = event.target
  const scaleX = node.scaleX()
  const scaleY = node.scaleY()

  const position = {
    x: clampToPage(node.x(), PAGE_W),
    y: clampToPage(node.y(), PAGE_H),
    rotation: node.rotation(),
  }

  if (element.type === 'image') {
    updateElement(element.id, {
      ...position,
      width: Math.max(20, node.width() * scaleX),
      height: Math.max(20, node.height() * scaleY),
    })
  } else if (element.type === 'text') {
    updateElement(element.id, {
      ...position,
      width: Math.max(80, node.width() * scaleX),
    })
  } else if (element.type === 'line') {
    updateElement(element.id, {
      ...position,
      width: Math.max(MIN_SHAPE_SIZE, node.width() * scaleX),
    })
  } else {
    updateElement(element.id, {
      ...position,
      width: Math.max(MIN_SHAPE_SIZE, node.width() * scaleX),
      height: Math.max(MIN_SHAPE_SIZE, node.height() * scaleY),
    })
  }

  node.scaleX(1)
  node.scaleY(1)
  isTransforming.value = false
  liveBox.value = null
  updateTransformer()
}

function updateTransformer() {
  nextTick(() => {
    const transformerNode = transformerRef.value?.getNode()
    const stage = stageRef.value?.getNode()

    if (!transformerNode || !stage) return

    const selectedNode =
      selectedId.value && !editingTextId.value ? stage.findOne(`#${selectedId.value}`) : null
    transformerNode.nodes(selectedNode ? [selectedNode] : [])
    transformerNode.getLayer()?.batchDraw()

    if (editingTextId.value) {
      resetStageCursor()
    } else if (selectedElement.value) {
      setStageCursor('grab')
    } else {
      resetStageCursor()
    }
  })
}

// ── Text editing ────────────────────────────────────────────────────────────

function updateTextEditorHeight() {
  nextTick(() => {
    const editor = textEditorRef.value
    const element = editingTextElement.value

    if (!editor || !element) return

    editor.style.height = 'auto'
    editor.style.height = `${Math.max(element.height * scale.value, editor.scrollHeight)}px`
  })
}

function startEditingText(element: TextElement) {
  selectElement(element.id)
  editingInitialText = element.text
  editingInitialHeight = element.height
  editingTextId.value = element.id
  editingTextValue.value = element.text
  resetStageCursor()
  updateTransformer()

  nextTick(() => {
    const editor = textEditorRef.value
    if (!editor) return

    editor.focus()
    editor.setSelectionRange(editor.value.length, editor.value.length)
    updateTextEditorHeight()
  })
}

async function startTextEditing(id: string, options: TextEditOptions = {}) {
  const element = state.value.elements[id]

  if (element?.type !== 'text') return

  startEditingText(element)
  await nextTick()

  if (options.selectAll && editingTextId.value === id) {
    textEditorRef.value?.select()
  }
}

function commitTextEdit() {
  const element = editingTextElement.value

  if (element) {
    const text = editingTextValue.value

    if (text.trim().length === 0) {
      deleteElement(element.id)
    } else {
      // A click on another element selects it before this edit ends, so the box is fitted
      // here rather than left to the watcher on the selected text.
      updateElement(element.id, {
        text,
        height: Math.max(element.height, fitTextHeight({ ...element, text })),
      })
    }
  }

  editingTextId.value = null
  editingTextValue.value = ''
  updateTransformer()
}

function cancelTextEdit() {
  const element = editingTextElement.value
  if (element && element.text !== editingInitialText) {
    updateElement(element.id, {
      text: editingInitialText,
      height: editingInitialHeight,
    })
  }

  editingTextId.value = null
  editingTextValue.value = ''
  updateTransformer()
}

function handleElementDoubleClick(element: ZineElement, event: KonvaEvent) {
  if (element.type !== 'text') return

  event.cancelBubble = true
  startEditingText(element)
}

function isTextEditKeepOpenTarget(target: HTMLElement | null) {
  return Boolean(
    target?.closest('[data-text-edit-keep-open]') && !target.closest('[data-text-edit-commit]')
  )
}

function clearKeepingTextEditOnPointer() {
  keepingTextEditOnPointer = false
  if (typeof window === 'undefined') return
  window.removeEventListener('pointerup', clearKeepingTextEditOnPointer)
  window.removeEventListener('pointercancel', clearKeepingTextEditOnPointer)
}

function syncEditingTextDraft(target: HTMLElement | null) {
  // Unlike inspector controls, Done must not write to history until activated.
  if (target?.closest('[data-text-edit-keep-open="finish"]')) return

  const element = editingTextElement.value
  if (!element) return

  const text = editingTextValue.value
  if (text.trim().length === 0) return

  updateElement(element.id, {
    text,
    height: Math.max(element.height, fitTextHeight({ ...element, text })),
  })
}

function handleTextEditorBlur(event: FocusEvent) {
  if (keepingTextEditOnPointer) {
    clearKeepingTextEditOnPointer()
    return
  }

  const nextTarget = event.relatedTarget as HTMLElement | null
  if (isTextEditKeepOpenTarget(nextTarget)) {
    syncEditingTextDraft(nextTarget)
    return
  }

  commitTextEdit()
}

function handleDocumentPointerDownWhileEditing(event: PointerEvent) {
  if (!editingTextId.value) return

  const target = event.target as HTMLElement | null
  if (!target || target.closest('.text-edit')) return

  if (isTextEditKeepOpenTarget(target)) {
    keepingTextEditOnPointer = true
    syncEditingTextDraft(target)
    window.addEventListener('pointerup', clearKeepingTextEditOnPointer, { once: true })
    window.addEventListener('pointercancel', clearKeepingTextEditOnPointer, { once: true })
    return
  }

  commitTextEdit()
}

function handleDocumentFocusInWhileEditing(event: FocusEvent) {
  if (!editingTextId.value) return

  const target = event.target as HTMLElement | null
  if (!target || target.closest('.text-edit') || isTextEditKeepOpenTarget(target)) return

  commitTextEdit()
}

function handleTextEditorInput(event: Event) {
  editingTextValue.value = (event.target as HTMLTextAreaElement).value
  updateTextEditorHeight()
}

function handleTextEditorKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    cancelTextEdit()
    return
  }

  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault()
    event.stopPropagation()
    commitTextEdit()
  }
}

function isInteractiveTarget(target: EventTarget | null) {
  const element = target as HTMLElement | null
  if (!element) return false

  return Boolean(
    element.closest(
      [
        'a[href]',
        'button',
        'input',
        'select',
        'textarea',
        '[contenteditable="true"]',
        '[role="button"]',
        '[role="checkbox"]',
        '[role="combobox"]',
        '[role="menuitem"]',
        '[role="option"]',
        '[role="radio"]',
        '[role="slider"]',
        '[role="switch"]',
        '[role="tab"]',
        '[tabindex]:not([tabindex="-1"])',
      ].join(',')
    )
  )
}

function handleWindowKeydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null
  if (target?.closest('[role="dialog"]')) return

  if (editingTextId.value) {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopImmediatePropagation()
      cancelTextEdit()
      return
    }

    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      event.stopImmediatePropagation()
      commitTextEdit()
    }
    return
  }

  if (event.key !== 'Enter' || isInteractiveTarget(target)) return

  const element = selectedElement.value
  if (element?.type !== 'text') return

  event.preventDefault()
  startEditingText(element)
}

// ── Images ──────────────────────────────────────────────────────────────────

function loadCanvasImages() {
  pruneCanvasImageMaps()

  for (const element of currentPageElements.value) {
    const src = getElementImageSrc(element)
    if (!src || loadedImages.has(src) || failedImages.has(src)) continue

    loadCachedHtmlImage(src)
      .then((image) => {
        if (!activeImageSources.value.has(src)) return
        loadedImages.set(src, image)
        failedImages.delete(src)
        updateTransformer()
        stageRef.value?.getNode().batchDraw()
      })
      .catch(() => {
        if (!activeImageSources.value.has(src)) return
        failedImages.add(src)
        updateTransformer()
      })
  }
}

function pruneCanvasImageMaps() {
  const activeSources = activeImageSources.value

  for (const src of loadedImages.keys()) {
    if (!activeSources.has(src)) {
      loadedImages.delete(src)
    }
  }

  for (const src of failedImages.keys()) {
    if (!activeSources.has(src)) {
      failedImages.delete(src)
    }
  }
}

function fitSelectedTextHeight() {
  const element = selectedElement.value
  if (element?.type !== 'text') return

  growTextBox(element, fitTextHeight(element))
}

function fitPageWebFontTextHeights() {
  for (const element of currentPageElements.value) {
    if (element.type !== 'text' || !isWebFont(element.fontFamily)) continue

    growTextBox(element, fitTextHeight(element))
  }
}

function refreshStageForFonts() {
  if (!isMounted) return

  fitPageWebFontTextHeights()

  const stage = stageRef.value?.getNode()
  if (!stage) return

  for (const node of stage.find('Text')) {
    node.fire('fontFamilyChange')
  }

  stage.batchDraw()
  updateTransformer()
}

function loadCanvasFonts() {
  const webFontElements = currentPageElements.value.filter(
    (element): element is TextElement => element.type === 'text' && isWebFont(element.fontFamily)
  )
  if (webFontElements.length === 0) return

  const version = ++fontLoadVersion
  void ensureZineFontsLoaded(webFontElements).then(() => {
    if (!isMounted || version !== fontLoadVersion) return
    refreshStageForFonts()
  })
}

function handleFontsLoadingDone() {
  const hasWebFontText = currentPageElements.value.some(
    (element) => element.type === 'text' && isWebFont(element.fontFamily)
  )
  if (!hasWebFontText) return

  refreshStageForFonts()
}

onMounted(() => {
  if (!containerRef.value) return

  isMounted = true
  resizeObserver = new ResizeObserver(([entry]) => {
    if (!entry) return
    const rect = entry.contentRect
    size.width = rect.width
    size.height = rect.height
  })
  resizeObserver.observe(containerRef.value)
  window.addEventListener('keydown', handleWindowKeydown)
  document.fonts?.addEventListener?.('loadingdone', handleFontsLoadingDone)
  loadCanvasImages()
  loadCanvasFonts()
  updateTransformer()
})

onBeforeUnmount(() => {
  isMounted = false
  fontLoadVersion++
  resizeObserver?.disconnect()
  clearKeepingTextEditOnPointer()
  window.removeEventListener('keydown', handleWindowKeydown)
  document.removeEventListener('pointerdown', handleDocumentPointerDownWhileEditing, true)
  document.removeEventListener('focusin', handleDocumentFocusInWhileEditing, true)
  document.fonts?.removeEventListener?.('loadingdone', handleFontsLoadingDone)
  isEditingText.value = false
})

watch(editingTextId, (id) => {
  isEditingText.value = id !== null
  if (typeof document === 'undefined') return

  if (id !== null) {
    document.addEventListener('pointerdown', handleDocumentPointerDownWhileEditing, true)
    document.addEventListener('focusin', handleDocumentFocusInWhileEditing, true)
    return
  }

  clearKeepingTextEditOnPointer()
  document.removeEventListener('pointerdown', handleDocumentPointerDownWhileEditing, true)
  document.removeEventListener('focusin', handleDocumentFocusInWhileEditing, true)
})

watch(selectedId, (nextSelectedId) => {
  if (!editingTextId.value || nextSelectedId === editingTextId.value) return
  commitTextEdit()
})

watch(
  () => editingTextElement.value?.fontFamily,
  () => {
    if (!editingTextId.value) return
    updateTextEditorHeight()
  }
)

watch(
  () => [
    state.value.selectedPageId,
    selectedId.value,
    currentPageElements.value.length,
    currentPageElements.value.map((element) => element.id).join(','),
    editingTextId.value,
    [...activeImageSources.value].join(','),
  ],
  () => {
    pruneCanvasImageMaps()
    loadCanvasImages()
    updateTransformer()
  },
  { flush: 'post' }
)

watch(
  () =>
    `${state.value.selectedPageId}|${currentPageElements.value
      .filter((element): element is TextElement => element.type === 'text')
      .map(
        (element) =>
          `${element.id}:${element.fontFamily}:${element.fontStyle}:${getNonAsciiSignature(element.text)}`
      )
      .join(',')}`,
  () => {
    loadCanvasFonts()
  },
  { flush: 'post' }
)

// A text box only draws the lines that fit its height. When the selected text gets
// more lines (typed, a bigger size, a narrower box) or a smaller height than its lines
// need, its box grows to show them all. It never shrinks, so nothing moves under a text
// that gets shorter.
watch(
  () => {
    const element = selectedElement.value
    return element?.type === 'text'
      ? [
          element.id,
          element.text,
          element.width,
          element.height,
          element.fontSize,
          element.fontFamily,
          element.fontStyle,
          element.lineHeight,
        ].join('|')
      : null
  },
  () => {
    fitSelectedTextHeight()
  },
  { immediate: true }
)

// The toolbar is clamped to the stage area, which needs its real width.
watch(
  () => [showToolbar.value, selectedElement.value?.type],
  () => {
    if (toolbarRef.value) toolbarWidth.value = toolbarRef.value.offsetWidth
  },
  { flush: 'post' }
)

defineExpose({
  pendingTextEdit: computed(() => {
    const element = editingTextElement.value
    const text = editingTextValue.value
    if (!element || text === element.text) return
    return { id: element.id, text }
  }),
  hasPendingText: computed(() =>
    Boolean(editingTextElement.value && editingTextValue.value !== editingTextElement.value.text)
  ),
  startTextEditing,
  commitTextEdit,
})
</script>

<template>
  <div
    ref="containerRef"
    class="canvas"
    :class="{ 'is-compact': compact }"
    @dragover="handleCanvasDragOver"
    @dragleave="handleCanvasDragLeave"
    @drop="handleCanvasDrop"
    @mouseleave="handleCanvasMouseLeave"
  >
    <div class="wrap">
      <div class="spread" :class="{ 'is-reversed': activeSide === 'right' }">
        <div
          ref="activePageRef"
          class="page page-active"
          :class="{ 'is-layout-target': layoutDropPageId === activePageId }"
          :style="[pageStyle, { background: currentPageStyle.backgroundColor }]"
          data-testid="active-page"
          @dragover="handleStageAreaDragOver"
          @dragleave="handleStageAreaDragLeave"
          @drop="handleStageAreaDrop"
        >
          <VStage
            ref="stageRef"
            :config="stageConfig"
            class="stage"
            :style="stageStyle"
            @mousedown="handleStagePointer"
            @touchstart="handleStagePointer"
            @mousemove="handleStageMouseMove"
          >
            <VLayer :config="layerConfig">
              <VRect :config="backgroundConfig" />
              <VRect v-if="textureConfig" :key="currentPageStyle.texture" :config="textureConfig" />

              <VGroup :config="contentConfig">
                <component
                  :is="nodeComponent(element)"
                  v-for="element in currentPageElements"
                  :key="element.id"
                  :config="nodeConfig(element)"
                  @mousedown="(event: KonvaEvent) => handleElementPointer(element, event)"
                  @touchstart="(event: KonvaEvent) => handleElementPointer(element, event)"
                  @mouseenter="(event: KonvaEvent) => handleElementPointerEnter(element, event)"
                  @mouseleave="(event: KonvaEvent) => handleElementPointerLeave(event)"
                  @dragstart="handleDragStart"
                  @dragmove="(event: KonvaEvent) => handleDragMove(element, event)"
                  @dragend="(event: KonvaEvent) => handleDragEnd(element, event)"
                  @transformstart="handleTransformStart"
                  @transform="(event: KonvaEvent) => handleTransform(element, event)"
                  @transformend="(event: KonvaEvent) => handleTransformEnd(element, event)"
                  @dblclick="(event: KonvaEvent) => handleElementDoubleClick(element, event)"
                  @dbltap="(event: KonvaEvent) => handleElementDoubleClick(element, event)"
                />
                <template v-if="showsShapeDropTargets">
                  <VShape
                    v-for="shape in fillableShapesOnPage"
                    :key="`drop-target-${shape.id}`"
                    :config="shapeDropHighlightConfig(shape)"
                  />
                </template>
              </VGroup>

              <VRect v-if="state.previewGuides" :config="safeMarginConfig" />
              <VTransformer ref="transformerRef" :config="transformerConfig" />
            </VLayer>
          </VStage>

          <div v-if="showIntro" class="intro ed-light">
            <h3>{{ t('editor.empty.title') }}</h3>
            <p class="photo-hint">
              <span v-if="!compact" class="drop-hint">{{ t('editor.empty.drop') }}</span>
              {{ t('editor.empty.upTo') }}
            </p>
            <button type="button" class="ed-btn-primary" @click="emit('request-upload')">
              <Icon name="i-lucide-image-plus" aria-hidden="true" />
              {{ t('editor.empty.choose') }}
            </button>
            <button
              type="button"
              class="ed-btn-line"
              :aria-label="t('editor.empty.useTemplate')"
              :aria-describedby="templatePagesId"
              @click="emit('open-templates')"
            >
              <Icon name="i-lucide-layout-template" aria-hidden="true" />
              {{ t('editor.empty.useTemplate') }}
              <small :id="templatePagesId">{{ t('editor.empty.templatePages') }}</small>
            </button>
            <button type="button" class="ed-btn-line" @click="emit('start-blank')">
              <Icon name="i-lucide-file" aria-hidden="true" />
              {{ t('editor.empty.blank') }}
            </button>
            <button type="button" class="ed-btn-line open-file" @click="emit('open-file')">
              <Icon name="i-lucide-folder-open" aria-hidden="true" />
              {{ t('editor.empty.openFile') }}
            </button>
          </div>

          <div v-if="editingTextElement" class="text-edit" :style="textEditorStyle">
            <textarea
              ref="textEditorRef"
              :aria-label="t('editor.canvas.editText')"
              class="text-edit-input"
              :style="textEditorFontStyle"
              :value="editingTextValue"
              @blur="handleTextEditorBlur"
              @input="handleTextEditorInput"
              @keydown="handleTextEditorKeydown"
            />
            <i class="text-edit-handle is-tl" /><i class="text-edit-handle is-tr" />
            <i class="text-edit-handle is-bl" /><i class="text-edit-handle is-br" />
          </div>

          <div
            v-if="showToolbar && selectedElement"
            ref="toolbarRef"
            class="toolbar ed-light"
            role="toolbar"
            :aria-label="t('editor.actions.label')"
            :style="toolbarStyle"
          >
            <template v-if="canFitToPage(selectedElement)">
              <button
                type="button"
                class="tool has-label"
                :title="
                  selectedElement.type === 'pattern' ? t('editor.actions.fillPaperHint') : undefined
                "
                @click="coverPage"
              >
                <Icon name="i-lucide-expand" aria-hidden="true" />
                {{ t('editor.actions.fill') }}
              </button>
              <button
                type="button"
                class="tool has-label"
                :title="
                  selectedElement.type === 'pattern' ? t('editor.actions.fitPaperHint') : undefined
                "
                @click="containPage"
              >
                <Icon name="i-lucide-scan" aria-hidden="true" />
                {{ t('editor.actions.fit') }}
              </button>
              <span class="tool-sep" aria-hidden="true" />
            </template>
            <button
              type="button"
              class="tool"
              :aria-label="t('editor.actions.forward')"
              :title="t('editor.actions.forward')"
              @click="bringForward"
            >
              <Icon name="i-lucide-bring-to-front" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="tool"
              :aria-label="t('editor.actions.backward')"
              :title="t('editor.actions.backward')"
              @click="sendBackward"
            >
              <Icon name="i-lucide-send-to-back" aria-hidden="true" />
            </button>
            <span class="tool-sep" aria-hidden="true" />
            <button
              type="button"
              class="tool is-danger"
              :aria-label="t('editor.actions.delete')"
              :title="t('editor.actions.delete')"
              @click="removeSelected('toolbar')"
            >
              <Icon name="i-lucide-trash-2" aria-hidden="true" />
            </button>
          </div>

          <span v-if="showSizeTag && selectionBox" class="size-tag" :style="sizeTagStyle">
            {{ selectionBox.label }}
          </span>
        </div>

        <button
          v-if="facingId"
          ref="facingPageRef"
          type="button"
          class="page page-facing"
          :class="{ 'is-layout-target': layoutDropPageId === facingId }"
          :style="pageStyle"
          :aria-label="t('editor.canvas.editPage', { page: pageName(facingId) })"
          data-testid="facing-page"
          @click="selectFacingPage"
          @dragover="onLayoutDragOver($event, facingId)"
          @dragleave="onLayoutDragLeave($event, facingId)"
          @drop="onLayoutDrop($event, facingId, 'facing_page')"
        >
          <ZinePageRender :page-id="facingId" :width="pageWidth" />
        </button>
      </div>

      <div v-if="facingId" class="labels" :class="{ 'is-reversed': activeSide === 'right' }">
        <p class="label" :style="{ width: `${pageWidth}px` }">
          <strong>{{ pageLabel(activePageId) }}</strong>
          <span class="label-state">{{ t('editor.canvas.editing') }}</span>
        </p>
        <p class="label is-facing" :style="{ width: `${pageWidth}px` }">
          <strong>{{ pageLabel(facingId) }}</strong>
          <span>{{ t('editor.canvas.clickToEdit') }}</span>
        </p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.canvas {
  position: relative;
  display: flex;
  width: 100%;
  height: 100%;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.wrap {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 22px;
}

.spread {
  display: flex;
  gap: 1px;
  background: var(--mc-line);
  box-shadow:
    0 22px 54px rgb(7 18 15 / 42%),
    0 2px 6px rgb(7 18 15 / 22%);
}

.spread.is-reversed {
  flex-direction: row-reverse;
}

.canvas.is-compact .spread {
  box-shadow:
    0 14px 32px rgb(7 18 15 / 38%),
    0 2px 6px rgb(7 18 15 / 20%);
}

.page {
  position: relative;
  flex: none;
  background: #ffffff;
}

.page-active {
  z-index: 1;
  container-type: size;
}

/* A layout card is over this page: the accent frame of a drop target, drawn over the page. */
.page.is-layout-target::after {
  position: absolute;
  inset: 0;
  z-index: 5;
  border: 3px solid var(--mc-accent);
  content: '';
  pointer-events: none;
}

.page-facing.is-layout-target {
  opacity: 1;
}

.page-facing {
  display: block;
  padding: 0;
  border: 0;
  opacity: 0.72;
  transition: opacity 160ms ease;
}

.page-facing:hover,
.page-facing:focus-visible {
  opacity: 0.9;
}

.stage {
  position: absolute;
  touch-action: none;
}

/* Labels under the spread */

.labels {
  display: flex;
  gap: 2px;
}

.labels.is-reversed {
  flex-direction: row-reverse;
}

.label {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: var(--mc-mat-text);
  font-size: 12.5px;
  line-height: 16px;
}

.label strong {
  font-weight: 700;
}

.label.is-facing {
  color: var(--mc-mat-muted);
}

.label-state {
  color: var(--mc-accent-on-mat);
  font-family: var(--mc-font-mono);
  font-size: 11px;
  line-height: 14px;
}

/* First use */
.intro {
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: 2;
  display: grid;
  width: min(304px, 100% - 48px);
  gap: 8px;
  padding: 20px;
  border: 1.5px dashed var(--mc-line);
  border-radius: 6px;
  background: var(--mc-surface);
  text-align: center;
  transform: translate(-50%, -50%);
}

.intro h3 {
  margin: 0;
  font-family: var(--mc-font-display);
  font-size: 22px;
  letter-spacing: -0.02em;
  line-height: 1.15;
}

.photo-hint {
  margin: 0 0 6px;
  color: var(--mc-muted);
  line-height: 1.4;
}

.drop-hint {
  display: none;
}

@media (hover: hover) and (pointer: fine) {
  .drop-hint {
    display: block;
  }
}

.intro button {
  min-height: 44px;
  padding: 4px;
}

.intro small {
  color: var(--mc-muted);
  font-weight: 500;
  white-space: nowrap;
}

.intro .open-file {
  border-color: transparent;
  background: transparent;
  text-decoration: underline;
  text-underline-offset: 3px;
}

@container (height < 400px) {
  .intro {
    width: calc(100% - 24px);
    padding: 10px;
    gap: 6px;
  }

  .intro h3 {
    font-size: 18px;
  }

  .photo-hint {
    margin: 0;
    font-size: 12px;
  }
}

@container (height < 320px) {
  .intro {
    width: calc(100% - 12px);
    padding: 4px;
    gap: 3px;
  }

  .intro h3,
  .is-compact .photo-hint,
  .intro .iconify {
    display: none;
  }

  .intro button {
    flex-direction: column;
    gap: 0;
    font-size: 12px;
    white-space: normal;
  }
}

/* At desktop widths the header and dock can leave less height than the paper. */
@media (min-width: 1024px) and (max-height: 500px) {
  .intro {
    width: 360px;
    grid-template-columns: repeat(2, 1fr);
    max-height: calc(100dvh - 220px);
    overflow-y: auto;
  }

  .photo-hint {
    grid-column: 1 / -1;
  }
}

/* Inline text editor: the frame and its four corner marks stand in for the transformer. */

.text-edit {
  position: absolute;
  z-index: 3;
  outline: 2px solid var(--mc-guide);
  outline-offset: 4px;
}

.text-edit-input {
  display: block;
  box-sizing: border-box;
  width: 100%;
  min-height: inherit;
  margin: 0;
  padding: 0;
  overflow: hidden;
  border: 0;
  outline: 0;
  background: transparent;
  caret-color: var(--mc-guide);
  cursor: text;
  overflow-wrap: break-word;
  resize: none;
  white-space: pre-wrap;
}

.text-edit-handle {
  position: absolute;
  width: 12px;
  height: 12px;
  border: 2px solid var(--mc-guide);
  border-radius: 2px;
  background: #ffffff;
  pointer-events: none;
}

.text-edit-handle.is-tl {
  top: -11px;
  left: -11px;
}
.text-edit-handle.is-tr {
  top: -11px;
  right: -11px;
}
.text-edit-handle.is-bl {
  bottom: -11px;
  left: -11px;
}
.text-edit-handle.is-br {
  right: -11px;
  bottom: -11px;
}

/* Floating toolbar */

.toolbar {
  position: absolute;
  z-index: 4;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 4px;
  border: 1px solid var(--mc-line);
  border-radius: 6px;
  background: var(--mc-bg);
  box-shadow: 0 10px 28px rgb(7 18 15 / 28%);
  white-space: nowrap;
}

.tool {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 8px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--mc-ink);
  font-size: 12.5px;
  font-weight: 600;
  line-height: 16px;
  transition: background 140ms ease;
}

.tool.has-label {
  padding: 0 10px;
}

.tool:hover {
  background: var(--mc-surface);
}

.tool .iconify {
  width: 15px;
  height: 15px;
}

.tool.is-danger {
  color: var(--mc-accent-hover);
}

.tool.is-danger:hover {
  background: #fff3ee;
}

.tool-sep {
  width: 1px;
  height: 18px;
  background: var(--mc-line);
}

/* Size tag */

.size-tag {
  position: absolute;
  z-index: 4;
  padding: 3px 8px;
  border-radius: 4px;
  background: var(--mc-ink);
  color: var(--mc-bg);
  font-family: var(--mc-font-mono);
  font-size: 11.5px;
  font-weight: 500;
  line-height: 15px;
  pointer-events: none;
  transform: translateX(-50%);
  white-space: nowrap;
}
</style>
