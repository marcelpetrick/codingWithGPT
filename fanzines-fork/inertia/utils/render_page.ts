import { Group } from 'konva/lib/Group'
import { Layer } from 'konva/lib/Layer'
import { Stage } from 'konva/lib/Stage'
import type { PageStyle, ZineElement, ZineState } from '~/types/zine'
import { PAGE_H, PAGE_W } from '~/utils/zine_layout'
import {
  createOffscreenContainer,
  loadRenderAssets,
  renderElementsIntoGroup,
  renderPageBackgroundIntoGroup,
} from '~/utils/render_zine'

type RenderPageOptions = {
  // Width of the page in CSS pixels; the height follows the panel ratio.
  width: number
  pixelRatio?: number
  fonts?: ZineState['fonts']
  pageStyle?: PageStyle
}

// Renders one page with the same nodes the sheet and the PDF use, so thumbnails
// and the facing page match what gets printed.
export async function renderPageCanvas(elements: ZineElement[], options: RenderPageOptions) {
  if (typeof window === 'undefined') return null

  const checkFaces = await loadRenderAssets(elements, options.fonts)

  const scale = options.width / PAGE_W
  const width = options.width
  const height = PAGE_H * scale
  const container = createOffscreenContainer(width, height)
  const stage = new Stage({ container, width, height })

  try {
    const layer = new Layer()
    const root = new Group({ scaleX: scale, scaleY: scale })

    stage.add(layer)
    layer.add(root)
    renderPageBackgroundIntoGroup(root, options.pageStyle)

    await renderElementsIntoGroup(root, elements)
    checkFaces()
    layer.draw()

    return stage.toCanvas({ pixelRatio: options.pixelRatio ?? 1 })
  } finally {
    stage.destroy()
    container.remove()
  }
}
