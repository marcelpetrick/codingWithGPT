import { computed, ref, watch, type Ref } from 'vue'

type Point = { x: number; y: number }
const center = { x: 0, y: 0 }
const MAX_ZOOM = 3

// Keep the point between the fingers stationary as the canvas re-renders at the new size.
export function useReaderZoom(
  stage: Ref<HTMLElement | null>,
  size: { width: number; height: number },
  fitWidth: Ref<number>,
  pageRatio: number
) {
  const zoom = ref(1)
  const offset = ref(center)
  const pointers = new Map<number, Point>()
  let tapStart: Point | undefined
  let lastTap: (Point & { time: number }) | undefined

  const pageWidth = computed(() => Math.round(fitWidth.value * zoom.value))
  const canZoomIn = computed(() => zoom.value < MAX_ZOOM)
  const zoomed = computed(() => zoom.value > 1)

  function panTo(x: number, y: number) {
    const limitX = Math.max(0, (pageWidth.value - size.width) / 2)
    const limitY = Math.max(0, (pageWidth.value * pageRatio - size.height) / 2)
    offset.value = {
      x: Math.max(-limitX, Math.min(x, limitX)),
      y: Math.max(-limitY, Math.min(y, limitY)),
    }
  }

  function zoomTo(level: number, from = center, to = from) {
    const next = Math.max(1, Math.min(level, MAX_ZOOM))
    const ratio = next / zoom.value
    zoom.value = next
    panTo(to.x - (from.x - offset.value.x) * ratio, to.y - (from.y - offset.value.y) * ratio)
  }

  function resetZoom() {
    zoom.value = 1
    offset.value = center
    pointers.clear()
    tapStart = lastTap = undefined
  }

  watch(() => [size.width, size.height], resetZoom)

  function point(event: PointerEvent) {
    const rect = stage.value!.getBoundingClientRect()
    return {
      x: event.clientX - rect.left - rect.width / 2,
      y: event.clientY - rect.top - rect.height / 2,
    }
  }

  function distance(a: Point, b: Point) {
    return Math.hypot(a.x - b.x, a.y - b.y)
  }

  function midpoint(a: Point, b: Point) {
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  }

  function start(event: PointerEvent) {
    if (event.button !== 0 || !stage.value) return
    stage.value.setPointerCapture(event.pointerId)
    const current = point(event)
    pointers.set(event.pointerId, current)
    tapStart = pointers.size === 1 ? current : undefined
    if (!tapStart) lastTap = undefined
  }

  function move(event: PointerEvent) {
    const previous = pointers.get(event.pointerId)
    if (!previous) return
    const current = point(event)
    pointers.set(event.pointerId, current)
    if (tapStart && distance(tapStart, current) > 10) tapStart = lastTap = undefined

    if (pointers.size === 1 && zoomed.value) {
      panTo(offset.value.x + current.x - previous.x, offset.value.y + current.y - previous.y)
      return
    }
    if (pointers.size !== 2) return
    const [a, b] = pointers.values()
    const other = a === current ? b : a
    const span = distance(previous, other)
    if (span < 1) return
    zoomTo(
      (zoom.value * distance(current, other)) / span,
      midpoint(previous, other),
      midpoint(current, other)
    )
  }

  function end(event: PointerEvent) {
    if (!pointers.delete(event.pointerId) || !tapStart) return
    const current = point(event)
    const startPoint = tapStart
    tapStart = undefined
    if (distance(startPoint, current) > 10) return

    if (lastTap && event.timeStamp - lastTap.time < 350 && distance(lastTap, current) < 30) {
      zoomTo(zoomed.value ? 1 : 2, current)
      lastTap = undefined
      return
    }
    lastTap = { ...current, time: event.timeStamp }
  }

  function cancel(event: PointerEvent) {
    if (!pointers.has(event.pointerId)) return
    pointers.clear()
    tapStart = lastTap = undefined
  }

  function handlePanKey(event: KeyboardEvent) {
    if (!zoomed.value || event.altKey || event.ctrlKey || event.metaKey) return
    const delta = {
      ArrowRight: [-60, 0],
      ArrowLeft: [60, 0],
      ArrowUp: [0, 60],
      ArrowDown: [0, -60],
    }[event.key]
    if (!delta) return
    event.preventDefault()
    event.stopPropagation()
    panTo(offset.value.x + delta[0], offset.value.y + delta[1])
  }

  return {
    pageWidth,
    zoom,
    zoomed,
    canZoomIn,
    offset,
    zoomTo,
    resetZoom,
    start,
    move,
    end,
    cancel,
    handlePanKey,
  }
}
