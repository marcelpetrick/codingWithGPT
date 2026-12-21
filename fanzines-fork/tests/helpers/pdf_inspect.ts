import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import type { Page } from 'playwright'
import { pixelHexAt, unfilterPngRows } from '#tests/helpers/png_decode'
import type {
  PdfDocumentInfo,
  PdfImagePlacement,
  PdfObject,
  PdfPageInfo,
} from '#tests/helpers/types'

export const DIGITAL_PORTRAIT_WIDTH_PT = (148.5 * 72) / 25.4
export const DIGITAL_LANDSCAPE_WIDTH_PT = (297 * 72) / 25.4
export const DIGITAL_PAGE_HEIGHT_PT = (210 * 72) / 25.4

export const DIGITAL_PAGE_COLORS = [
  { pageId: 'front-cover', hex: '#c81e1e' },
  { pageId: 'p1', hex: '#d97706' },
  { pageId: 'p2', hex: '#15803d' },
  { pageId: 'p3', hex: '#0f766e' },
  { pageId: 'p4', hex: '#1d4ed8' },
  { pageId: 'p5', hex: '#6d28d9' },
  { pageId: 'p6', hex: '#be185d' },
  { pageId: 'back-cover', hex: '#374151' },
] as const

export async function applyDistinctPageColors(page: Page) {
  await page.getByRole('button', { name: 'Custom color', exact: true }).click()
  const hexInput = page.getByLabel('Hex code', { exact: true })

  for (const { pageId, hex } of DIGITAL_PAGE_COLORS) {
    await page.getByTestId(`page-tile-${pageId}`).click()
    await hexInput.fill(hex)
    await hexInput.press('Enter')
  }
}

function parsePdfObjects(buffer: Buffer): Map<number, PdfObject> {
  const text = buffer.toString('latin1')
  const objects = new Map<number, PdfObject>()
  const headerPattern = /(\d+)\s+0\s+obj\b/g

  for (;;) {
    const match = headerPattern.exec(text)
    if (!match) break

    const id = Number(match[1])
    const bodyStart = match.index + match[0].length
    const nextEndObj = text.indexOf('endobj', bodyStart)
    if (nextEndObj === -1) break

    const nextStream = text.indexOf('stream', bodyStart)
    if (nextStream === -1 || nextStream > nextEndObj) {
      objects.set(id, { id, dict: text.slice(bodyStart, nextEndObj), stream: null })
      headerPattern.lastIndex = nextEndObj + 'endobj'.length
      continue
    }

    const dict = text.slice(bodyStart, nextStream)
    const afterStream = nextStream + 'stream'.length
    const lineBreakLength =
      text[afterStream] === '\r' && text[afterStream + 1] === '\n'
        ? 2
        : text[afterStream] === '\n'
          ? 1
          : 0
    const streamStart = afterStream + lineBreakLength

    const lengthMatch = dict.match(/\/Length\s+(\d+)/)
    const streamEnd = lengthMatch
      ? streamStart + Number(lengthMatch[1])
      : text.indexOf('endstream', streamStart)

    if (streamEnd === -1) break

    const endObjAfterStream = text.indexOf('endobj', streamEnd)
    if (endObjAfterStream === -1) break

    objects.set(id, { id, dict, stream: buffer.subarray(streamStart, streamEnd) })
    headerPattern.lastIndex = endObjAfterStream + 'endobj'.length
  }

  return objects
}

function inspectImage(imageObj: PdfObject) {
  if (!imageObj.stream) {
    throw new Error(`PDF image object ${imageObj.id} has no stream`)
  }

  const widthMatch = imageObj.dict.match(/\/Width\s+(\d+)/)
  const heightMatch = imageObj.dict.match(/\/Height\s+(\d+)/)
  if (!widthMatch || !heightMatch) {
    throw new Error(`PDF image object ${imageObj.id} is missing /Width or /Height`)
  }

  const width = Number(widthMatch[1])
  const height = Number(heightMatch[1])
  const channels = Number(imageObj.dict.match(/\/Colors\s+(\d+)/)?.[1] ?? 3)
  const predictor = Number(imageObj.dict.match(/\/Predictor\s+(\d+)/)?.[1] ?? 1)
  const inflated = imageObj.dict.includes('/FlateDecode')
    ? inflateSync(imageObj.stream)
    : imageObj.stream

  const pixels = predictor >= 10 ? unfilterPngRows(inflated, width, height, channels) : inflated
  const sample = (x: number, y: number) =>
    pixelHexAt(pixels, width, height, channels, Math.floor(width * x), Math.floor(height * y))
  return { width, height, sample, centerHex: sample(0.5, 0.5) }
}

function extractXObjectMap(resourcesDict: string): Map<string, number> {
  const xObjects = new Map<string, number>()
  const sectionMatch = resourcesDict.match(/\/XObject\s*<<([\s\S]*?)>>/)
  if (!sectionMatch) return xObjects

  for (const match of sectionMatch[1].matchAll(/\/(I\d+)\s+(\d+)\s+0\s+R/g)) {
    xObjects.set(match[1], Number(match[2]))
  }

  return xObjects
}

function decodeContentStream(contentObj: PdfObject): string {
  if (!contentObj.stream) return ''
  if (contentObj.dict.includes('/FlateDecode')) {
    return inflateSync(contentObj.stream).toString('latin1')
  }

  return contentObj.stream.toString('latin1')
}

export function inspectPdf(filePath: string): PdfDocumentInfo {
  const buffer = readFileSync(filePath)
  const objects = parsePdfObjects(buffer)

  const pagesObject = [...objects.values()].find((obj) => /\/Type\s*\/Pages\b/.test(obj.dict))
  if (!pagesObject) {
    throw new Error(`No /Pages catalog found in ${filePath}`)
  }

  const countMatch = pagesObject.dict.match(/\/Count\s+(\d+)/)
  const kidsMatch = pagesObject.dict.match(/\/Kids\s*\[([^\]]+)\]/)
  if (!countMatch || !kidsMatch) {
    throw new Error(`Incomplete /Pages object in ${filePath}`)
  }

  const pageCount = Number(countMatch[1])
  const pageIds = [...kidsMatch[1].matchAll(/(\d+)\s+0\s+R/g)].map((match) => Number(match[1]))
  const pages: PdfPageInfo[] = []

  for (const pageObjId of pageIds) {
    const pageObj = objects.get(pageObjId)
    if (!pageObj) {
      throw new Error(`Missing PDF page object ${pageObjId}`)
    }

    const mediaBoxMatch = pageObj.dict.match(
      /\/MediaBox\s*\[\s*[\d.-]+\s+[\d.-]+\s+([\d.]+)\s+([\d.]+)\s*\]/
    )
    if (!mediaBoxMatch) {
      throw new Error(`Missing /MediaBox on PDF page object ${pageObjId}`)
    }

    const widthPt = Number(mediaBoxMatch[1])
    const heightPt = Number(mediaBoxMatch[2])
    const orientation = widthPt > heightPt ? 'landscape' : 'portrait'

    const resourcesRef = pageObj.dict.match(/\/Resources\s+(\d+)\s+0\s+R/)
    const resourcesDict = resourcesRef
      ? (objects.get(Number(resourcesRef[1]))?.dict ?? '')
      : pageObj.dict
    const xObjectMap = extractXObjectMap(resourcesDict)

    const contentsRef = pageObj.dict.match(/\/Contents\s+(\d+)\s+0\s+R/)
    const contentsObj = contentsRef ? objects.get(Number(contentsRef[1])) : undefined
    const contentText = contentsObj ? decodeContentStream(contentsObj) : ''

    const images: PdfImagePlacement[] = []
    for (const match of contentText.matchAll(
      /([\d.]+)\s+0\s+0\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+cm\s+\/(I\d+)\s+Do/g
    )) {
      const name = match[5]
      const imageObjId = xObjectMap.get(name)
      const imageObj = imageObjId ? objects.get(imageObjId) : undefined
      if (!imageObj) {
        throw new Error(`Missing XObject ${name} referenced on page ${pageObjId}`)
      }

      images.push({
        name,
        widthPt: Number(match[1]),
        heightPt: Number(match[2]),
        xPt: Number(match[3]),
        yPt: Number(match[4]),
        ...inspectImage(imageObj),
      })
    }

    pages.push({ widthPt, heightPt, orientation, images })
  }

  return { pageCount, pages }
}
