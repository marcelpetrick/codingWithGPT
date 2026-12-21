import { ref } from 'vue'
import { registerZineSessionReset } from '~/composables/use_zine_store'
import { FANZINE_MIME_TYPE } from '~/types/fanzine_file'
import type { PageId } from '~/types/zine'

export type DragFileKind = 'none' | 'images' | 'fanzine' | 'unknown' | 'unsupported'

const FANZINE_CANDIDATE_MIMES = new Set([
  FANZINE_MIME_TYPE,
  'application/zip',
  'application/x-zip-compressed',
  'application/octet-stream',
])

const isDragActive = ref(false)
const dragKind = ref<DragFileKind>('none')
// How many images are being dragged, when the browser says so before the drop:
// null when it does not, 0 when it reports files and none of them is an image.
const dragFileCount = ref<number | null>(null)
// The thumbnail under the pointer: a drop there starts the batch at that page.
const dragStartPageId = ref<PageId | null>(null)
// The fillable shape under the pointer when dragging a single image over the canvas.
const shapeDropTargetId = ref<string | null>(null)
let dragDepth = 0

function resetDrag() {
  dragDepth = 0
  isDragActive.value = false
  dragKind.value = 'none'
  dragFileCount.value = null
  dragStartPageId.value = null
  shapeDropTargetId.value = null
}

registerZineSessionReset(resetDrag)

function inspectDraggedFiles(event: DragEvent): { kind: DragFileKind; imageCount: number | null } {
  const items = Array.from(event.dataTransfer?.items ?? [])
  const files = items.filter((item) => item.kind === 'file')
  if (files.length === 0) {
    return { kind: 'unknown', imageCount: null }
  }

  const hasExactFanzine = files.some((item) => item.type === FANZINE_MIME_TYPE)
  if (hasExactFanzine) {
    return { kind: 'fanzine', imageCount: 0 }
  }

  const imageCount = files.filter((item) => item.type.startsWith('image/')).length
  const emptyTypeCount = files.filter((item) => item.type === '').length
  const candidateArchiveCount = files.filter((item) =>
    FANZINE_CANDIDATE_MIMES.has(item.type)
  ).length

  if (files.length === 1 && candidateArchiveCount === 1) {
    return { kind: 'fanzine', imageCount: 0 }
  }

  if (imageCount > 0) {
    return { kind: 'images', imageCount: imageCount + emptyTypeCount }
  }

  if (emptyTypeCount > 0) {
    return { kind: 'unknown', imageCount: emptyTypeCount }
  }

  return { kind: 'unsupported', imageCount: 0 }
}

export function useZineDragState() {
  function markDragEnter(event?: DragEvent) {
    dragDepth += 1
    isDragActive.value = true

    if (event) {
      const inspected = inspectDraggedFiles(event)
      if (inspected.kind !== 'unknown' || dragKind.value === 'none') {
        dragKind.value = inspected.kind
      }
      dragFileCount.value = inspected.imageCount ?? dragFileCount.value
    }
  }

  function markDragLeave() {
    dragDepth = Math.max(0, dragDepth - 1)
    if (dragDepth === 0) {
      resetDrag()
    }
  }

  function isShapeImageDrag(hasFillableShapes: boolean): boolean {
    if (dragKind.value === 'fanzine' || dragKind.value === 'unsupported') {
      return false
    }

    return (
      isDragActive.value &&
      dragStartPageId.value === null &&
      dragFileCount.value !== 0 &&
      (dragFileCount.value === null || dragFileCount.value === 1) &&
      hasFillableShapes
    )
  }

  return {
    isDragActive,
    dragKind,
    dragFileCount,
    dragStartPageId,
    shapeDropTargetId,
    isShapeImageDrag,
    markDragEnter,
    markDragLeave,
    resetDrag,
  }
}
