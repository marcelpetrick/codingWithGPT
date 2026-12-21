import { Text as KonvaText } from 'konva/lib/shapes/Text'
import type { TextElement } from '../types/zine.js'
import { getFontCssStack } from './zine_fonts.js'

type TextMeasure = Pick<
  TextElement,
  'text' | 'width' | 'fontFamily' | 'fontSize' | 'fontStyle' | 'lineHeight'
>

// Konva draws only the lines that fit the box, so add a unit of slack for rounding.
export function fitTextHeight(element: TextMeasure) {
  const node = new KonvaText({
    text: element.text,
    width: element.width,
    fontFamily: getFontCssStack(element.fontFamily),
    fontSize: element.fontSize,
    fontStyle: element.fontStyle,
    lineHeight: element.lineHeight,
    wrap: 'word',
  })
  const height = node.height()
  node.destroy()
  return Math.ceil(height) + 1
}
