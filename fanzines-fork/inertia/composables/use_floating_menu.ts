import { nextTick, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'

export function useFloatingMenu(options: {
  triggerRef: Ref<HTMLElement | null>
  menuRef: Ref<HTMLElement | null>
  getTrigger?: () => HTMLElement | null
  updatePosition: () => void
  onOpen?: () => void
}) {
  const open = ref(false)
  const getTrigger = () => options.getTrigger?.() ?? options.triggerRef.value

  function toggle() {
    open.value = !open.value
  }

  function close(restoreFocus = false) {
    if (!open.value) return
    open.value = false
    if (!restoreFocus) return
    getTrigger()?.focus()
  }

  function handleDocumentPointerDown(event: PointerEvent) {
    if (!open.value) return
    const target = event.target as Node | null
    if (
      target &&
      (options.triggerRef.value?.contains(target) || options.menuRef.value?.contains(target))
    ) {
      return
    }
    close()
  }

  function handleWindowKeydown(event: KeyboardEvent) {
    if (!open.value || event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    close(true)
  }

  function handleViewportChange() {
    if (!open.value) return
    options.updatePosition()
  }

  function detachWindowListeners() {
    if (typeof window === 'undefined') return
    window.removeEventListener('keydown', handleWindowKeydown, true)
    window.removeEventListener('resize', handleViewportChange)
    window.removeEventListener('scroll', handleViewportChange, true)
  }

  watch(open, async (isOpen) => {
    if (typeof window === 'undefined') return

    if (!isOpen) {
      detachWindowListeners()
      return
    }

    window.addEventListener('keydown', handleWindowKeydown, true)
    window.addEventListener('resize', handleViewportChange)
    window.addEventListener('scroll', handleViewportChange, true)
    await nextTick()
    if (!open.value) return
    options.updatePosition()
    options.onOpen?.()
  })

  onMounted(() => {
    document.addEventListener('pointerdown', handleDocumentPointerDown)
  })

  onBeforeUnmount(() => {
    document.removeEventListener('pointerdown', handleDocumentPointerDown)
    detachWindowListeners()
  })

  return { open, toggle, close }
}
