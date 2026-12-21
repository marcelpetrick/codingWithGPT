import type { LoadedFont } from '~/types/fanzine_file'
import type { Group } from 'konva/lib/Group'
import { Shape } from 'konva/lib/Shape'
import { Image as KonvaImage } from 'konva/lib/shapes/Image'
import { Rect } from 'konva/lib/shapes/Rect'
import { Text as KonvaText } from 'konva/lib/shapes/Text'
import {
  getElementImageSrc,
  type FillableShapeElement,
  type PageStyle,
  type ZineElement,
} from '~/types/zine'
import { loadCachedHtmlImage } from '~/utils/zine_image_cache'
import { getFilteredImageSource } from '~/utils/image_filters'
import { isBundledFont } from '~/utils/bundled_fonts'
import { ensureZineFontsLoaded, getFontCssStack, requireDocumentFace } from '~/utils/zine_fonts'
import { pageBackgroundRectConfig, pageTextureRectConfig } from '~/utils/page_background'
import {
  circleNodeConfig,
  lineNodeConfig,
  patternNodeConfig,
  rectNodeConfig,
  type ShapeImageSource,
} from '~/utils/zine_shapes'

async function loadShapeFillImageSource(
  element: FillableShapeElement
): Promise<ShapeImageSource | undefined> {
  if (!element.fillImage) return undefined
  const { src, filter, risographColor } = element.fillImage
  return getFilteredImageSource(await loadCachedHtmlImage(src), src, filter, risographColor)
}

export function createOffscreenContainer(width: number, height: number) {
  const container = document.createElement('div')
  Object.assign(container.style, {
    position: 'fixed',
    left: '-10000px',
    top: '0',
    width: `${width}px`,
    height: `${height}px`,
    pointerEvents: 'none',
  })
  document.body.appendChild(container)
  return container
}

async function createElementNode(element: ZineElement) {
  switch (element.type) {
    case 'image': {
      const image = await loadCachedHtmlImage(element.src)
      return new KonvaImage({
        image: getFilteredImageSource(image, element.src, element.filter, element.risographColor),
        x: element.x,
        y: element.y,
        width: element.width,
        height: element.height,
        rotation: element.rotation,
        opacity: element.opacity,
        listening: false,
      })
    }
    case 'text':
      return new KonvaText({
        x: element.x,
        y: element.y,
        width: element.width,
        height: element.height,
        rotation: element.rotation,
        opacity: element.opacity,
        text: element.text,
        fontFamily: getFontCssStack(element.fontFamily),
        fontSize: element.fontSize,
        fontStyle: element.fontStyle,
        fill: element.fill,
        align: element.align,
        lineHeight: element.lineHeight,
        wrap: 'word',
        listening: false,
      })
    case 'rect':
      return new Shape({
        ...rectNodeConfig(element, await loadShapeFillImageSource(element)),
        listening: false,
      })
    case 'circle':
      return new Shape({
        ...circleNodeConfig(element, await loadShapeFillImageSource(element)),
        listening: false,
      })
    case 'line':
      return new Shape({ ...lineNodeConfig(element), listening: false })
    case 'pattern':
      return new Shape({ ...patternNodeConfig(element), listening: false })
  }
}

export function renderPageBackgroundIntoGroup(group: Group, style?: PageStyle) {
  group.add(new Rect(pageBackgroundRectConfig(style)))
  const textureConfig = pageTextureRectConfig(style)
  if (textureConfig) group.add(new Rect(textureConfig))
}

// Start all downloads before drawing so slow images do not block later layers or pages.
export async function loadRenderAssets(elements: ZineElement[], fonts?: LoadedFont[]) {
  const sources = new Set(elements.map(getElementImageSrc).filter((src) => src !== null))
  await Promise.all([
    ensureZineFontsLoaded(elements, { fonts: fonts ?? [] }),
    ...Array.from(sources, loadCachedHtmlImage),
  ])

  // Images and other faces can finish later. Check registration again at the synchronous draw.
  return () => {
    for (const element of elements) {
      if (element.type === 'text' && isBundledFont(element.fontFamily)) {
        requireDocumentFace(element.fontFamily, fonts)
      }
    }
  }
}

export async function renderElementsIntoGroup(group: Group, elements: ZineElement[]) {
  for (const element of elements) group.add(await createElementNode(element))
}
