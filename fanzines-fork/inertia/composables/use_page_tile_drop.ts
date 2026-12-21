import type { PageId } from '~/types/zine'
import { useZineImageImport } from '~/composables/use_zine_image_import'
import { useZineDragState } from '~/composables/use_zine_drag_state'
import { usePageLayouts } from '~/composables/use_page_layouts'
import { isFileDrag, isLeavingElement } from '~/utils/drag'

export function usePageTileDrop() {
  const { processImageFiles } = useZineImageImport()
  const { dragStartPageId, resetDrag } = useZineDragState()
  const { onLayoutDragOver, onLayoutDragLeave, onLayoutDrop } = usePageLayouts()

  function onTileDragOver(event: DragEvent, pageId: PageId) {
    if (onLayoutDragOver(event, pageId) || !isFileDrag(event)) return
    event.preventDefault()
    dragStartPageId.value = pageId
  }

  function onTileDragLeave(event: DragEvent, pageId: PageId) {
    if (onLayoutDragLeave(event, pageId) || !isFileDrag(event)) return
    if (!isLeavingElement(event)) return

    if (dragStartPageId.value === pageId) dragStartPageId.value = null
  }

  function onTileDrop(event: DragEvent, pageId: PageId) {
    if (onLayoutDrop(event, pageId, 'page_tile') || !isFileDrag(event)) return
    event.preventDefault()
    event.stopPropagation()
    resetDrag()
    const files = Array.from(event.dataTransfer?.files ?? [])
    void processImageFiles(files, {
      inputMethod: 'drag_drop',
      dropTarget: 'page_tile',
      startPageId: pageId,
    })
  }

  return {
    onTileDragOver,
    onTileDragLeave,
    onTileDrop,
  }
}
