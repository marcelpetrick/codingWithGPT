import { computed } from 'vue'
import type { PageId } from '~/types/zine'
import { READING_SPREADS } from '~/utils/zine_layout'
import { useZineStore } from '~/composables/use_zine_store'
import { useZineEditorView } from '~/composables/use_zine_editor_view'
import { useTrackedZinePageSelection } from '~/composables/use_tracked_zine_page_selection'
import { usePageTileDrop } from '~/composables/use_page_tile_drop'
import { useLayoutDragState } from '~/composables/use_page_layouts'

export function usePageSpreadNavigator(compact: boolean) {
  const { state } = useZineStore()
  const { mode, dropTargetPageIds } = useZineEditorView()
  const { selectTrackedPage } = useTrackedZinePageSelection()
  const { onTileDragOver, onTileDragLeave, onTileDrop } = usePageTileDrop()
  const { layoutDropPageId } = useLayoutDragState()

  // In review nothing is being edited, so no page is marked as current.
  function isActive(pageId: PageId) {
    return mode.value === 'design' && state.value.selectedPageId === pageId
  }

  function isDropTarget(pageId: PageId) {
    return dropTargetPageIds.value.includes(pageId) || layoutDropPageId.value === pageId
  }

  const spreadPageGroups = computed(() =>
    READING_SPREADS.map((spread) => spread.filter((pageId): pageId is PageId => pageId !== null))
  )

  function choosePage(pageId: PageId) {
    if (mode.value === 'review') {
      mode.value = 'design'
      selectTrackedPage(pageId, {
        ...(compact ? { compact: true } : {}),
        input_method: 'review_thumbnail',
      })
      return
    }

    selectTrackedPage(pageId, {
      compact,
      input_method: compact ? 'page_selector_compact' : 'page_selector',
    })
  }

  return {
    spreadPageGroups,
    isActive,
    isDropTarget,
    choosePage,
    onTileDragOver,
    onTileDragLeave,
    onTileDrop,
  }
}
