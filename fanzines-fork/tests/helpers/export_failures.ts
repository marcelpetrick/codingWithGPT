import { orbitLettering } from '#tests/helpers/font_exports'
import type { TestContext } from '@japa/runner/core'
import type { Page } from 'playwright'

export async function openFailedBlankDownload({ browserContext, visit, route }: TestContext) {
  await browserContext.route('**/sw.js*', (request) => request.abort())
  const page = await visit(route('localized.editor', { locale: 'en' }))
  await page.setViewportSize({ width: 1024, height: 600 })
  await page.getByRole('button', { name: 'Review', exact: true }).click()
  await page.getByRole('radio', { name: 'Digital PDF', exact: true }).check()
  await page.route('**/jspdf.js*', (request) => request.abort('connectionfailed'), { times: 1 })
  const digital = { name: 'Download digital PDF', exact: true }
  await page.getByRole('button', digital).click()
  const warning = page.getByRole('dialog', { name: 'Download a blank file?', exact: true })
  await warning.getByRole('button', digital).click()
  const alert = page.getByRole('alert')
  await page.assertVisible(alert)
  const retry = page.getByRole('button', { name: 'Retry download', exact: true })
  return { page, alert, warning, retry }
}

// Fail a single browser canvas encoding, then let the next download use the real API.
export async function failNextCanvasEncoding(page: Page) {
  await page.evaluate(`(() => {
    const canvas = HTMLCanvasElement.prototype
    const { toBlob, toDataURL } = canvas
    function restore() {
      Object.assign(canvas, { toBlob, toDataURL })
    }
    canvas.toBlob = (callback) => {
      restore()
      callback(null)
    }
    canvas.toDataURL = () => {
      restore()
      throw new DOMException('Canvas unavailable', 'InvalidStateError')
    }
  })()`)
}

export async function reviewOrbit(
  { visit, route, browserContext }: TestContext,
  {
    locale = 'en',
    open = 'Opened Orbit',
    review = 'Review',
    width = 1440,
  }: {
    locale?: 'es' | 'en' | 'pt-br' | 'fr'
    open?: string
    review?: string
    width?: number
  } = {}
) {
  // The PDF request must reach the network for interruption and retry.
  await browserContext.route('**/sw.js*', (request) => request.abort())
  const page = await visit(
    locale === 'es' ? route('editor') : route('localized.editor', { locale })
  )
  page.setDefaultTimeout(10000)
  await page.setViewportSize({ width, height: width === 844 ? 390 : 844 })
  await page.getByTestId('fanzine-file-input').setInputFiles(await orbitLettering())
  await page.assertVisible(page.getByText(open, { exact: true }))
  await page.getByRole('button', { name: review, exact: true }).press('Enter')
  const sheet = page.getByTestId('sheet-preview').getByRole('img')
  await page.assertVisible(sheet)
  return { page, sheet }
}
