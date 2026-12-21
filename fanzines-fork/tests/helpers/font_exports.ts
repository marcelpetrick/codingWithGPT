import { readFileSync } from 'node:fs'
import app from '@adonisjs/core/services/app'
import type { PdfImagePlacement } from '#tests/helpers/types'
import type { Page } from 'playwright'
import type { TestContext } from '@japa/runner/core'
import { prepareEnglishEditor, disconnectEditor } from '#tests/helpers/pwa'
import { discardLocalDraft } from '#tests/helpers/draft_backup'
import { inspectPdf } from '#tests/helpers/pdf_inspect'
import { decodePngPixels, pixelHexAt } from '#tests/helpers/png_decode'
import { createZipArchive, readZipArchive } from '../../inertia/utils/zip.js'

// Both fixture faces advance by 60 units at size 100. A proportional substitute
// would fit both words on the first line and stop well before the clipped edge.
export async function orbitLettering() {
  const entries = await readZipArchive(readFileSync(app.makePath('tests/fixtures/orbit.fanzine')))
  const json = entries.find((entry) => entry.name === 'zine.json')!
  const doc = JSON.parse(new TextDecoder().decode(json.data))
  const otf = entries.find((entry) => entry.name.endsWith('.otf'))!
  const [title] = doc.pages[0].elements
  Object.assign(title, {
    x: 100,
    y: 150,
    width: 620,
    height: 250,
    fontSize: 100,
    text: 'ÉEiiiiiiii Eiiiiiiiii',
    fill: '#000000',
  })
  doc.pages[0].elements.push({
    ...title,
    id: 'caption',
    fontFamily: 'fz-' + otf.name.slice(6, -4),
    x: 880,
    y: 950,
    text: 'iiiiiiiiii',
    rotation: 90,
    opacity: 0.5,
  })
  // The left page of the first spread has the same lettering and a line extending
  // past its right edge. The facing page must stay blank on the imposed sheet.
  doc.pages[1].elements = [
    ...doc.pages[0].elements.map((item: { id: string }) => ({ ...item, id: 'inside-' + item.id })),
    { ...title, id: 'bleed', x: 800, y: 650, text: 'iiiiiiiiii' },
  ]
  json.data = new TextEncoder().encode(JSON.stringify(doc))
  return {
    name: 'orbit.fanzine',
    mimeType: 'application/zip',
    buffer: Buffer.from(createZipArchive(entries)),
  }
}

export async function reviewOfflineLettering(ctx: TestContext, width: number, height: number) {
  await prepareEnglishEditor(ctx)
  await disconnectEditor(ctx)
  const page = await ctx.visit(ctx.route('localized.editor', { locale: 'en' }))
  page.setDefaultTimeout(15000)
  await page.setViewportSize({ width, height })
  await page.getByTestId('fanzine-file-input').setInputFiles(await orbitLettering())
  await page.assertVisible(page.getByText('Opened Orbit', { exact: true }))
  await page.getByRole('button', { name: 'Review', exact: true }).press('Enter')
  return page
}

export async function downloadOfflineLettering(
  ctx: TestContext,
  {
    format,
    width,
    height,
    action,
  }: { format: string; width: number; height: number; action: string }
) {
  const page = await reviewOfflineLettering(ctx, width, height)
  if (format === 'pages' || format === 'spreads') {
    await page.getByRole('radio', { name: 'Digital PDF', exact: true }).check()
    if (format === 'spreads')
      await page.getByRole('button', { name: '5 spreads', exact: true }).press('Enter')
  }
  if (format === 'social') {
    await page.getByRole('radio', { name: 'Social carousel (ZIP)', exact: true }).check()
  }
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: action, exact: true }).press('Enter'),
  ])
  return downloadedLettering(page, await download.path(), format)
}

export async function downloadAfterReset(
  { browserContext, visit, route }: TestContext,
  reopen: boolean
) {
  // Let the browser intercept the library request even when the offline cache is available.
  await browserContext.route('**/sw.js*', (request) => request.abort())
  const page = await visit(route('localized.editor', { locale: 'en' }))
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.getByTestId('fanzine-file-input').setInputFiles(await orbitLettering())
  await page.assertVisible(page.getByText('Opened Orbit', { exact: true }))
  await page.getByRole('button', { name: 'Custom color', exact: true }).click()
  const hex = page.getByLabel('Hex code', { exact: true })
  await hex.fill('#c81e1e')
  await hex.press('Enter')
  await page.getByRole('button', { name: 'Review', exact: true }).click()
  await page.getByRole('radio', { name: 'Digital PDF', exact: true }).check()

  const resume = Promise.withResolvers<void>()
  await page.route(
    '**/jspdf.js*',
    async (request) => {
      await resume.promise
      await request.continue()
    },
    { times: 1 }
  )
  await Promise.all([
    page.waitForRequest('**/jspdf.js*'),
    page.getByRole('button', { name: 'Download digital PDF', exact: true }).click(),
  ])
  await page.assertNotExists(page.getByRole('button', { name: 'Reset zine', exact: true }))
  await page.getByRole('button', { name: 'Back to editing', exact: true }).click()
  await discardLocalDraft(page)
  await page.assertVisible(page.getByText('0 of 8 pages', { exact: true }))
  if (reopen) {
    await page.getByTestId('fanzine-file-input').setInputFiles(await orbitLettering())
    await page.assertInputValue(page.getByTestId('editor-title-input'), 'Orbit')
  }
  const downloaded = page.waitForEvent('download', { timeout: 12000 })
  resume.resolve()
  const download = await downloaded
  const pdf = inspectPdf((await download.path())!)
  return { page, cover: pdf.pages[0].images[0] }
}

function redSamples(
  sample: PdfImagePlacement['sample'],
  left: number,
  top: number,
  width: number,
  height: number
) {
  return Array.from({ length: width * height }, (_, index) => {
    const x = left + (index % width)
    const y = top + Math.floor(index / width)
    return Number.parseInt(sample(x, y).slice(1, 3), 16)
  })
}

// Two page widths to the right of the cover on the A4 sheet.
export function facingPageInk(sample: PdfImagePlacement['sample']) {
  return Math.min(...redSamples(sample, 2010, 650, 160, 120))
}

// Inspect ink in page units, independent of the export resolution.
export function lettering(sample: PdfImagePlacement['sample']) {
  const darkest = (...box: [number, number, number, number]) =>
    Math.min(...redSamples(sample, ...box))
  // Compare adjacent É and E on the same baseline. Hinting can move both
  // glyphs by a pixel in a reduced WebP or carousel preview.
  const glyphTop = (x: number) => {
    const index = redSamples(sample, x, 110, 50, 150).findIndex((red) => red < 100)
    if (index < 0) throw new Error('Missing title glyph')
    return Math.floor(index / 50)
  }
  return {
    // The regular OTF has thinner stems than the bold TTF despite having the same advance.
    get captionInk() {
      const caption = redSamples(sample, 755, 1010, 135, 300)
      return caption.reduce((ink, red) => ink + 255 - red, 0) / 128
    },
    get accentHeight() {
      return glyphTop(165) - glyphTop(105)
    },
    lastBold: darkest(640, 175, 60, 85),
    wrapped: darkest(640, 295, 60, 85),
    get captionOpacity() {
      // Sample the start of the caption, away from the cropped end.
      return 1 - darkest(765, 960, 115, 160) / 255
    },
    rotated: darkest(765, 1310, 115, 60),
    clipped: darkest(765, 1370, 115, 43),
  }
}

export function previewPixels(data: Uint8Array, social = false): PdfImagePlacement['sample'] {
  const { pixels, width, height, channels } = decodePngPixels(data)
  // The default 4:5 slide centers a 1120.5px high cover.
  const pageHeight = social ? 1120.5 : height
  const pageWidth = social ? (pageHeight * 74.25) / 105 : width
  return (x, y) =>
    pixelHexAt(
      pixels,
      width,
      height,
      channels,
      Math.floor((width - pageWidth) / 2 + (x * pageWidth) / 1000),
      Math.floor((height - pageHeight) / 2 + (y * pageHeight) / 1414)
    )
}

export async function downloadedLettering(
  page: Page,
  path: string,
  format: string
): Promise<PdfImagePlacement['sample']> {
  if (format === 'editable' || format === 'social') {
    const entries = await readZipArchive(readFileSync(path))
    if (format === 'social')
      return previewPixels(entries.find((entry) => entry.name === '01-cover.png')!.data, true)
    const cover = entries.find((entry) => entry.name.startsWith('preview/cover.'))!
    const url =
      'data:image/' +
      cover.name.split('.').pop() +
      ';base64,' +
      Buffer.from(cover.data).toString('base64')
    const png = await page.evaluate<string>(`(async () => {
      const image=new Image()
      image.src='${url}'
      await image.decode()
      const canvas=document.createElement('canvas')
      canvas.width=image.width
      canvas.height=image.height
      canvas.getContext('2d').drawImage(image,0,0)
      return canvas.toDataURL()
    })()`)
    return previewPixels(Buffer.from(png.split(',')[1], 'base64'))
  }
  const pdf = inspectPdf(path)
  const { sample } = pdf.pages[format === 'spreads' ? 1 : 0].images[0]
  if (format === 'print') return (x, y) => sample((1 + x / 1000) / 4, (1 + y / 1414) / 2)
  return (x, y) => sample(x / 1000, y / 1414)
}
