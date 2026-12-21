import { isShapeElement, type ZineElement } from '~/types/zine'
import { PAGE_H, PAGE_W, SAFE_MARGIN, getRotatedBounds } from '~/utils/zine_layout'
import { hasPaint } from '~/utils/zine_shapes'
import { useZineStore } from '~/composables/use_zine_store'
import { useZineAnalytics } from '~/composables/use_zine_analytics'

export type HorizontalAlignment = 'left' | 'center' | 'right'
export type VerticalAlignment = 'top' | 'middle' | 'bottom'
export type DeleteInputMethod = 'inspector' | 'toolbar' | 'mobile_bar' | 'keyboard'

const ALIGNMENT_EPSILON = 1
const HORIZONTAL_ALIGNMENTS: HorizontalAlignment[] = ['left', 'center', 'right']
const VERTICAL_ALIGNMENTS: VerticalAlignment[] = ['top', 'middle', 'bottom']

function paintedBounds(element: ZineElement) {
  const half = isShapeElement(element) && hasPaint(element.stroke) ? element.strokeWidth / 2 : 0
  if (!half) return getRotatedBounds(element)

  const isLine = element.type === 'line'
  const left = isLine ? 0 : -half
  const top = -half
  const radians = (element.rotation * Math.PI) / 180
  return getRotatedBounds({
    x: element.x + left * Math.cos(radians) - top * Math.sin(radians),
    y: element.y + left * Math.sin(radians) + top * Math.cos(radians),
    width: element.width - left * 2,
    height: isLine ? half * 2 : element.height + half * 2,
    rotation: element.rotation,
  })
}

function alignedCoord(
  origin: number,
  min: number,
  max: number,
  pageSize: number,
  pos: 'start' | 'center' | 'end'
) {
  const offset = origin - min
  const span = max - min
  if (pos === 'start') return offset
  if (pos === 'center') return (pageSize - span) / 2 + offset
  return pageSize - span + offset
}

const elementX = (element: ZineElement, alignment: HorizontalAlignment) => {
  const { left, right } = paintedBounds(element)
  return alignedCoord(
    element.x,
    left,
    right,
    PAGE_W,
    alignment === 'left' ? 'start' : alignment === 'center' ? 'center' : 'end'
  )
}

const elementY = (element: ZineElement, alignment: VerticalAlignment) => {
  const { top, bottom } = paintedBounds(element)
  return alignedCoord(
    element.y,
    top,
    bottom,
    PAGE_H,
    alignment === 'top' ? 'start' : alignment === 'middle' ? 'center' : 'end'
  )
}

const isAligned = (value: number, target: number) => Math.abs(value - target) < ALIGNMENT_EPSILON
const hasHorizontalMovement = (element: ZineElement) =>
  HORIZONTAL_ALIGNMENTS.some((a) => !isAligned(element.x, elementX(element, a)))
const hasVerticalMovement = (element: ZineElement) =>
  VERTICAL_ALIGNMENTS.some((a) => !isAligned(element.y, elementY(element, a)))

const PAPER_BOUNDS = {
  cover: { x: 0, y: 0, width: PAGE_W, height: PAGE_H },
  contain: {
    x: SAFE_MARGIN,
    y: SAFE_MARGIN,
    width: PAGE_W - SAFE_MARGIN * 2,
    height: PAGE_H - SAFE_MARGIN * 2,
  },
}

function pageFitBounds(element: ZineElement, fit: 'contain' | 'cover') {
  if (element.type === 'pattern') return PAPER_BOUNDS[fit]
  if (element.type !== 'image') return null
  const sourceWidth = element.naturalWidth || element.width
  const sourceHeight = element.naturalHeight || element.height
  const scale = (fit === 'contain' ? Math.min : Math.max)(
    PAGE_W / sourceWidth,
    PAGE_H / sourceHeight
  )
  const width = sourceWidth * scale
  const height = sourceHeight * scale
  return { x: (PAGE_W - width) / 2, y: (PAGE_H - height) / 2, width, height }
}

export const canFitToPage = (element: ZineElement) =>
  element.type === 'image' || element.type === 'pattern'

export function useZineElementActions() {
  const {
    elementCount,
    selectedElement,
    updateElement,
    deleteElement,
    moveElementForward,
    moveElementBackward,
  } = useZineStore()
  const { trackZineEvent } = useZineAnalytics()

  const fitSelected = (fit: 'cover' | 'contain') => {
    const element = selectedElement.value
    const bounds = element && pageFitBounds(element, fit)
    if (element && bounds) updateElement(element.id, { ...bounds, rotation: 0 })
  }

  return {
    coverPage: () => fitSelected('cover'),
    containPage: () => fitSelected('contain'),
    alignHorizontal: (alignment: HorizontalAlignment) => {
      const element = selectedElement.value
      if (element && hasHorizontalMovement(element)) {
        updateElement(element.id, { x: elementX(element, alignment) })
      }
    },
    alignVertical: (alignment: VerticalAlignment) => {
      const element = selectedElement.value
      if (element && hasVerticalMovement(element)) {
        updateElement(element.id, { y: elementY(element, alignment) })
      }
    },
    canAlignHorizontal: () =>
      Boolean(selectedElement.value && hasHorizontalMovement(selectedElement.value)),
    canAlignVertical: () =>
      Boolean(selectedElement.value && hasVerticalMovement(selectedElement.value)),
    isHorizontallyAligned: (alignment: HorizontalAlignment) => {
      const el = selectedElement.value
      return Boolean(el && hasHorizontalMovement(el) && isAligned(el.x, elementX(el, alignment)))
    },
    isVerticallyAligned: (alignment: VerticalAlignment) => {
      const el = selectedElement.value
      return Boolean(el && hasVerticalMovement(el) && isAligned(el.y, elementY(el, alignment)))
    },
    bringForward: () => {
      if (selectedElement.value) moveElementForward(selectedElement.value.id)
    },
    sendBackward: () => {
      if (selectedElement.value) moveElementBackward(selectedElement.value.id)
    },
    removeSelected: (inputMethod: DeleteInputMethod) => {
      const element = selectedElement.value
      if (!element) return
      deleteElement(element.id)
      trackZineEvent('zine_element_deleted', {
        page_id: element.pageId,
        element_type: element.type,
        input_method: inputMethod,
        element_count: elementCount.value,
      })
    },
  }
}
