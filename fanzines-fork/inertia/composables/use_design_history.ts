import { computed, onScopeDispose, ref, shallowReactive, watch } from 'vue'
import {
  registerImageSrcRewrite,
  retainSnapshotObjectUrls,
  useZineStore,
} from '~/composables/use_zine_store'
import type { ZineSnapshot } from '~/types/zine'
import { rewriteElementsImageSrcs } from '~/utils/cloud_asset_urls'

const MAX_EDITS = 30

function serializeHistoryState({
  elements,
  pageElementIds,
  pageStyles,
}: Pick<ZineSnapshot, 'elements' | 'pageElementIds' | 'pageStyles'>) {
  return JSON.stringify([elements, pageElementIds, pageStyles])
}

export function useDesignHistory(
  onEdit: (before: ZineSnapshot | undefined, after: ZineSnapshot) => void
) {
  const { state, documentGeneration, selectedElement, captureSnapshot, restoreSnapshot } =
    useZineStore()
  const history = shallowReactive<{ snapshot: ZineSnapshot; release: () => void }[]>([])
  const index = ref(-1)
  let restoredElements: ZineSnapshot['elements'] | undefined

  function discardFrom(start: number) {
    for (const entry of history.splice(start)) entry.release()
  }

  watch(
    documentGeneration,
    () => {
      index.value = -1
      restoredElements = undefined
      discardFrom(0)
    },
    { flush: 'sync' }
  )

  const unregisterImageSrcRewrite = registerImageSrcRewrite((transform) => {
    for (const entry of history) {
      rewriteElementsImageSrcs(entry.snapshot.elements, transform)
    }
  })

  onScopeDispose(() => {
    unregisterImageSrcRewrite()
    discardFrom(0)
  })

  // Vue batches one edit's mutations. Selection, title and export preferences
  // are independent of the canvas and must neither create nor rewind edits.
  const edits = watch(
    [() => state.value.elements, () => serializeHistoryState(state.value)],
    ([elements, serialized]) => {
      if (elements === restoredElements) {
        restoredElements = undefined
        return
      }

      // Rewriting an asset URL in place (e.g., saving a cloud copy) updates
      // existing history snapshots first and must not create a bogus undo step.
      const current = history[index.value]?.snapshot
      if (current && serialized === serializeHistoryState(current)) return

      discardFrom(index.value + 1)

      const snapshot = captureSnapshot()
      // A batch import selects each image before navigating to the final page.
      if (selectedElement.value) snapshot.selectedPageId = selectedElement.value.pageId
      onEdit(history[index.value]?.snapshot, snapshot)
      history.push({ snapshot, release: retainSnapshotObjectUrls(snapshot) })
      if (history.length > MAX_EDITS + 1) history.shift()?.release()
      index.value = history.length - 1
    },
    // Include the canvas's automatic text fitting in the edit that triggered it.
    { immediate: true, flush: 'post' }
  )

  // Ranges emit many input events during a drag. Keep rendering those
  // changes, but snapshot just the final value when the pointer is released.
  let drag: AbortController | undefined
  onScopeDispose(() => drag?.abort())

  function groupSliderDrag(event: PointerEvent) {
    if (!(event.target instanceof HTMLInputElement) || event.target.type !== 'range') return
    if (!event.isPrimary || event.button !== 0 || drag) return

    drag = new AbortController()
    edits.pause()
    const finish = () => {
      drag?.abort()
      drag = undefined
      edits.resume()
    }
    const options = { capture: true, signal: drag.signal }
    window.addEventListener('pointerup', finish, options)
    window.addEventListener('pointercancel', finish, options)
    window.addEventListener('blur', finish, { signal: drag.signal })
  }

  function move(step: -1 | 1) {
    const target = index.value + step
    const entry = history[target]
    if (drag || !entry) return

    const { documentMeta, exportGuides, exportSafeMargins } = state.value
    restoreSnapshot({
      ...entry.snapshot,
      selectedPageId: history[Math.max(index.value, target)]!.snapshot.selectedPageId,
      documentMeta: documentMeta ?? entry.snapshot.documentMeta,
      exportGuides,
      exportSafeMargins,
    })
    restoredElements = state.value.elements
    index.value = target
  }

  return {
    groupSliderDrag,
    canUndo: computed(() => index.value > 0),
    canRedo: computed(() => index.value < history.length - 1),
    undo: () => move(-1),
    redo: () => move(1),
  }
}
