import { Group } from 'konva/lib/Group'
import { Layer } from 'konva/lib/Layer'
import { Stage } from 'konva/lib/Stage'
import { Rect } from 'konva/lib/shapes/Rect'
import type { ZineState } from '~/types/zine'
import {
  A4_H_MM,
  A4_W_MM,
  IMPOSED_PAGE_IDS,
  IMPOSITION_SLOTS,
  PAGE_H,
  PAGE_W,
  PANEL_H_MM,
  PANEL_W_MM,
  getImposedGroupTransform,
  getPageElements,
} from '~/utils/zine_layout'
import {
  createOffscreenContainer,
  loadRenderAssets,
  renderElementsIntoGroup,
  renderPageBackgroundIntoGroup,
} from '~/utils/render_zine'

type RenderSheetOptions = { pxPerMm: number; pixelRatio?: number }

export async function renderSheetCanvas(state: ZineState, options: RenderSheetOptions) {
  if (typeof window === 'undefined') return null

  const checkFaces = await loadRenderAssets(
    IMPOSED_PAGE_IDS.flatMap((pageId) => getPageElements(state, pageId)),
    state.fonts
  )
  const width = A4_W_MM * options.pxPerMm
  const height = A4_H_MM * options.pxPerMm
  const container = createOffscreenContainer(width, height)
  const stage = new Stage({ container, width, height })

  try {
    const layer = new Layer()
    const root = new Group({ scaleX: options.pxPerMm, scaleY: options.pxPerMm })
    stage.add(layer)
    layer.add(root)
    root.add(
      new Rect({ x: 0, y: 0, width: A4_W_MM, height: A4_H_MM, fill: '#ffffff', listening: false })
    )

    for (const pageId of IMPOSED_PAGE_IDS) {
      const { x, y, rotation } = getImposedGroupTransform(IMPOSITION_SLOTS[pageId])
      const pageGroup = new Group({
        x,
        y,
        rotation,
        scaleX: PANEL_W_MM / PAGE_W,
        scaleY: PANEL_H_MM / PAGE_H,
        clipX: 0,
        clipY: 0,
        clipWidth: PAGE_W,
        clipHeight: PAGE_H,
        listening: false,
      })
      renderPageBackgroundIntoGroup(pageGroup, state.pageStyles[pageId])
      await renderElementsIntoGroup(pageGroup, getPageElements(state, pageId))
      root.add(pageGroup)
    }

    checkFaces()
    layer.draw()
    return stage.toCanvas({ pixelRatio: options.pixelRatio ?? 1 })
  } finally {
    stage.destroy()
    container.remove()
  }
}

export async function renderSheetBlob(state: ZineState, options: RenderSheetOptions) {
  const canvas = await renderSheetCanvas(state, options)
  if (!canvas) return null
  try {
    return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  } finally {
    canvas.width = canvas.height = 0
  }
}
