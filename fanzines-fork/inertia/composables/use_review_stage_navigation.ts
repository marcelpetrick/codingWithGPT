import { onBeforeUnmount, onMounted, reactive, type Ref } from 'vue'

const SWIPE_THRESHOLD_PX = 44
const SWIPE_CLICK_SUPPRESS_MS = 250

type ReviewStageNavigationOptions = {
  onPrevious: () => void
  onNext: () => void
  ignoreSwipeSelector?: string
}

// Shared stage sizing, horizontal swipe, and arrow-key navigation for review previews.
export function useReviewStageNavigation(
  stageRef: Ref<HTMLElement | null>,
  options: ReviewStageNavigationOptions
) {
  const stageSize = reactive({ width: 0, height: 0 })

  let resizeObserver: ResizeObserver | null = null
  let swipeStart: { pointerId: number; x: number; y: number } | null = null
  let suppressClickUntil = 0

  function isSwipeClickSuppressed() {
    return typeof performance !== 'undefined' && performance.now() < suppressClickUntil
  }

  function clearSwipe() {
    swipeStart = null
  }

  function handleStagePointerDown(event: PointerEvent) {
    if (event.button !== 0) return

    const target = event.target as HTMLElement | null
    if (options.ignoreSwipeSelector && target?.closest(options.ignoreSwipeSelector)) return

    swipeStart = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    }
  }

  function handleStagePointerUp(event: PointerEvent) {
    if (!swipeStart || swipeStart.pointerId !== event.pointerId) return

    const dx = event.clientX - swipeStart.x
    const dy = event.clientY - swipeStart.y
    swipeStart = null

    if (Math.abs(dx) < SWIPE_THRESHOLD_PX) return
    if (Math.abs(dx) <= Math.abs(dy) * 1.2) return

    suppressClickUntil = performance.now() + SWIPE_CLICK_SUPPRESS_MS

    if (dx < 0) {
      options.onNext()
      return
    }

    options.onPrevious()
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return

    const target = event.target as HTMLElement | null
    const isInput = target?.matches('input, textarea, select, [contenteditable="true"]')
    if (isInput) return

    const inMenu = Boolean(target?.closest('[role="menu"], [role="listbox"]'))
    if (inMenu) return

    if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return

    event.preventDefault()

    if (event.key === 'ArrowRight') {
      options.onNext()
      return
    }

    options.onPrevious()
  }

  function measureStage() {
    const element = stageRef.value
    if (!element) return

    const rect = element.getBoundingClientRect()
    const nextWidth = Math.round(rect.width)
    const nextHeight = Math.round(rect.height)

    if (nextWidth !== stageSize.width) {
      stageSize.width = nextWidth
    }

    if (nextHeight !== stageSize.height) {
      stageSize.height = nextHeight
    }
  }

  onMounted(() => {
    measureStage()

    if (stageRef.value && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(measureStage)
      resizeObserver.observe(stageRef.value)
    }

    window.addEventListener('keydown', handleKeydown)
    window.addEventListener('pointerdown', clearSwipe, { capture: true })
    window.addEventListener('pointerup', handleStagePointerUp)
    window.addEventListener('pointercancel', clearSwipe)
    window.addEventListener('blur', clearSwipe)
  })

  onBeforeUnmount(() => {
    resizeObserver?.disconnect()
    resizeObserver = null
    window.removeEventListener('keydown', handleKeydown)
    window.removeEventListener('pointerdown', clearSwipe, { capture: true })
    window.removeEventListener('pointerup', handleStagePointerUp)
    window.removeEventListener('pointercancel', clearSwipe)
    window.removeEventListener('blur', clearSwipe)
  })

  return {
    stageSize,
    handleStagePointerDown,
    isSwipeClickSuppressed,
  }
}
