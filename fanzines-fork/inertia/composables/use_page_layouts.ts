import { computed, ref, watch } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import type { PageId, ZineElementDraft } from '~/types/zine'
import { buildPageLayoutElements, getPageLayout, type PageLayoutId } from '~/utils/page_layouts'
import { fitTextHeight } from '~/utils/fit_text_height'
import { ensureZineFontsLoaded, isWebFont } from '~/utils/zine_fonts'
import { registerZineSessionReset, useZineStore } from '~/composables/use_zine_store'
import { useZineAnalytics } from '~/composables/use_zine_analytics'
import { useZinePageLabels } from '~/composables/use_zine_page_labels'
import { useZineToast } from '~/composables/use_zine_toast'
import { isLeavingElement } from '~/utils/drag'

// A layout card being dragged carries its id under this type, so the editor never takes
// it for a photo being dropped (those carry 'Files').
const PAGE_LAYOUT_MIME = 'application/x-fanzines-page-layout'

export type LayoutInputMethod = 'click' | 'drag_drop'
export type LayoutDropTarget = 'canvas' | 'facing_page' | 'page_tile'
export type LayoutRemoveMethod = 'toast' | 'inspector'

// One layout added to one page: the elements it created (and any background color it
// replaced), so it can be taken back cleanly.
type LayoutStamp = {
  key: number
  layoutId: PageLayoutId
  pageId: PageId
  elementIds: string[]
  previousBackgroundColor?: string
  toastId?: string | number
}

// View state only, like useZineEditorView: none of it is part of the zine.
const stamps = ref<LayoutStamp[]>([])
const draggedLayoutId = ref<PageLayoutId | null>(null)
// The page a dragged layout would land on if it were dropped now.
const layoutDropPageId = ref<PageId | null>(null)
let stampCount = 0

// A reset leaves nothing to take back: the history and its toasts go with the zine.
function forgetLayouts() {
  const toast = useZineToast()
  for (const stamp of stamps.value) {
    if (stamp.toastId !== undefined) toast.remove(stamp.toastId)
  }

  stamps.value = []
  draggedLayoutId.value = null
  layoutDropPageId.value = null
}

registerZineSessionReset(forgetLayouts)

export function useLayoutDragState() {
  return { draggedLayoutId, layoutDropPageId }
}

export function isLayoutDrag(event: DragEvent) {
  return Boolean(event.dataTransfer?.types.includes(PAGE_LAYOUT_MIME))
}

function isPageLayoutId(value: string): value is PageLayoutId {
  return Boolean(getPageLayout(value))
}

export function usePageLayouts() {
  const {
    state,
    documentGeneration,
    elementCount,
    addElementDrafts,
    setPageStyle,
    growTextBox,
    deleteElements,
  } = useZineStore()
  const { t, locale, currentLocale } = useI18n()
  const toast = useZineToast()
  const { trackZineEvent } = useZineAnalytics()
  const { pagePlace } = useZinePageLabels()

  function layoutName(layoutId: PageLayoutId) {
    return t(`editor.layouts.names.${layoutId}`)
  }

  function buildLayout(layoutId: PageLayoutId): ZineElementDraft[] {
    const now = new Date()
    return buildPageLayoutElements(layoutId, t, {
      year: now.getFullYear(),
      month: new Intl.DateTimeFormat(currentLocale.value?.language ?? locale.value, {
        month: 'short',
        year: 'numeric',
      })
        .format(now)
        .toUpperCase(),
    })
  }

  // A text box only draws the lines that fit it, so one that wraps more in this
  // language than the layout planned for grows to show them all.
  function fitTextHeights(drafts: ZineElementDraft[]) {
    return drafts.map((draft) =>
      draft.type === 'text'
        ? { ...draft, height: Math.max(draft.height, fitTextHeight(draft)) }
        : draft
    )
  }

  function trackRemoval(stamp: LayoutStamp, inputMethod: LayoutRemoveMethod) {
    trackZineEvent('zine_page_layout_removed', {
      page_id: stamp.pageId,
      layout_id: stamp.layoutId,
      input_method: inputMethod,
      element_count: elementCount.value,
    })
  }

  // Only what is still on the page is taken back, and only that counts as a removal.
  function removeStamp(stamp: LayoutStamp, inputMethod: LayoutRemoveMethod) {
    const remaining = stamp.elementIds.filter((id) => state.value.elements[id])

    deleteElements(remaining)
    if (stamp.previousBackgroundColor !== undefined) {
      setPageStyle(stamp.pageId, { backgroundColor: stamp.previousBackgroundColor })
    }
    stamps.value = stamps.value.filter((item) => item.key !== stamp.key)

    if (inputMethod !== 'toast' && stamp.toastId !== undefined) {
      toast.remove(stamp.toastId)
    }

    if (remaining.length > 0 || stamp.previousBackgroundColor !== undefined) {
      trackRemoval(stamp, inputMethod)
    }
  }

  function refitTextHeightsAfterFontLoad(drafts: ZineElementDraft[], elementIds: string[]) {
    const usesWebFont = drafts.some((draft) => draft.type === 'text' && isWebFont(draft.fontFamily))
    if (!usesWebFont) return

    const generation = documentGeneration.value
    void ensureZineFontsLoaded(drafts).then(() => {
      if (generation !== documentGeneration.value) return
      for (const id of elementIds) {
        const element = state.value.elements[id]
        if (element?.type !== 'text') continue

        growTextBox(element, fitTextHeight(element))
      }
    })
  }

  // Appends the layout on top of what the page has, so a text layout lands over a photo
  // instead of replacing it. The toast and the inspector can take it back.
  function applyLayout(
    layoutId: PageLayoutId,
    pageId: PageId,
    inputMethod: LayoutInputMethod,
    dropTarget?: LayoutDropTarget
  ) {
    const layout = getPageLayout(layoutId)
    const previousBackgroundColor = layout?.backgroundColor
      ? state.value.pageStyles[pageId].backgroundColor
      : undefined
    const drafts = buildLayout(layoutId)
    const elementIds = addElementDrafts(pageId, fitTextHeights(drafts))
    if (layout?.backgroundColor) {
      setPageStyle(pageId, { backgroundColor: layout.backgroundColor })
    }
    refitTextHeightsAfterFontLoad(drafts, elementIds)
    const stamp: LayoutStamp = {
      key: ++stampCount,
      layoutId,
      pageId,
      elementIds,
      previousBackgroundColor,
    }

    stamps.value.push(stamp)
    trackZineEvent('zine_page_layout_added', {
      page_id: pageId,
      layout_id: layoutId,
      input_method: inputMethod,
      drop_target: dropTarget,
      layout_element_count: elementIds.length,
      element_count: elementCount.value,
    })

    // Canvas undo can remove the layout before its toast expires. Its undo
    // action must not restore the old background over a subsequent edit.
    const stopWatching = watch(
      () => elementIds.some((id) => state.value.elements[id]),
      (present) => {
        if (present || stamp.toastId === undefined) return
        toast.remove(stamp.toastId)
      }
    )
    stamp.toastId = toast.add({
      onDismiss: stopWatching,
      title: t('editor.layouts.added', { layout: layoutName(layoutId) }),
      description: t('editor.layouts.addedTo', {
        layout: layoutName(layoutId),
        page: pagePlace(pageId),
      }),
      actions: [
        {
          label: t('editor.layouts.undo'),
          icon: 'i-lucide-undo-2',
          onClick: () => removeStamp(stamp, 'toast'),
        },
      ],
    }).id
  }

  // The latest layout added to the open page that still has something on it.
  const lastStamp = computed(() => {
    const pageId = state.value.selectedPageId

    for (let index = stamps.value.length - 1; index >= 0; index--) {
      const stamp = stamps.value[index]
      if (stamp?.pageId === pageId && stamp.elementIds.some((id) => state.value.elements[id])) {
        return stamp
      }
    }

    return null
  })

  function startLayoutDrag(event: DragEvent, layoutId: PageLayoutId) {
    if (!event.dataTransfer) return

    event.dataTransfer.setData(PAGE_LAYOUT_MIME, layoutId)
    event.dataTransfer.effectAllowed = 'copy'
    draggedLayoutId.value = layoutId
  }

  function endLayoutDrag() {
    draggedLayoutId.value = null
    layoutDropPageId.value = null
  }

  // Each returns false when the drag is not a layout, so the caller can try files.
  function onLayoutDragOver(event: DragEvent, pageId: PageId) {
    if (!isLayoutDrag(event)) return false

    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
    layoutDropPageId.value = pageId
    return true
  }

  function onLayoutDragLeave(event: DragEvent, pageId: PageId) {
    if (!isLayoutDrag(event)) return false
    if (!isLeavingElement(event)) return true

    if (layoutDropPageId.value === pageId) layoutDropPageId.value = null
    return true
  }

  function onLayoutDrop(event: DragEvent, pageId: PageId, dropTarget: LayoutDropTarget) {
    if (!isLayoutDrag(event)) return false

    event.preventDefault()
    event.stopPropagation()

    const layoutId = event.dataTransfer?.getData(PAGE_LAYOUT_MIME) ?? ''
    if (isPageLayoutId(layoutId)) applyLayout(layoutId, pageId, 'drag_drop', dropTarget)

    endLayoutDrag()
    return true
  }

  return {
    draggedLayoutId,
    layoutDropPageId,
    lastStamp,
    layoutName,
    buildLayout,
    fitTextHeights,
    refitTextHeightsAfterFontLoad,
    applyLayout,
    removeStamp,
    forgetLayouts,
    startLayoutDrag,
    endLayoutDrag,
    onLayoutDragOver,
    onLayoutDragLeave,
    onLayoutDrop,
  }
}
