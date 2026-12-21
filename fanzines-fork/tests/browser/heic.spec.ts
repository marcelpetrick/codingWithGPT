import { saveFile } from '#tests/helpers/save_menu'
import { readFileSync } from 'node:fs'
import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { discardLocalDraft } from '#tests/helpers/draft_backup'
import { inspectFanzineArchive } from '#tests/helpers/fanzine_inspect'
import { inspectPdf } from '#tests/helpers/pdf_inspect'

test.group('HEIC import', () => {
  test('saves a rotated HEIC as an upright, resized JPEG and prints the reopened archive', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const [picker] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: 'Choose photos', exact: true }).click(),
    ])
    // Encoded as 3000 x 1500 with a quarter-turn irot property.
    await picker.setFiles({
      name: 'portrait.HEIC',
      mimeType: 'image/heic',
      buffer: readFileSync(app.makePath('tests/fixtures/rotated-3000x1500.heic')),
    })
    await page.assertVisible(page.getByText('portrait.HEIC', { exact: true }))

    const archive = await saveFile(page)
    const archivePath = await archive.path()
    const { document, allHashesValid } = inspectFanzineArchive(archivePath)
    assert.isTrue(allHashesValid)
    assert.lengthOf(Object.keys(document.assets), 1)
    assert.include(Object.values(document.assets)[0], {
      mimeType: 'image/jpeg',
      naturalWidth: 1200,
      naturalHeight: 2400,
    })

    await discardLocalDraft(page)
    await page.getByTestId('fanzine-file-input').setInputFiles({
      name: archive.suggestedFilename(),
      mimeType: 'application/vnd.fanzines+zip',
      buffer: readFileSync(archivePath),
    })
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page
      .getByRole('radiogroup', { name: 'Export format', exact: true })
      .getByRole('radio', { name: 'Digital PDF', exact: true })
      .click()
    const [pdf] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download digital PDF', exact: true }).click(),
    ])
    const cover = inspectPdf(await pdf.path()).pages[0]
    // Both HEIC and JPEG are lossy. Allow small differences around the original #2f5bea.
    assert.match(cover.images[0].centerHex, /^#[23][0-9a-f]5[0-9a-f]e[0-9a-f]$/)
  })

  test('exports a small HEIC as a JPEG without enlarging it after rotating a phone', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 390, height: 844 })
    const [picker] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: 'Choose photos', exact: true }).click(),
    ])
    await picker.setFiles(app.makePath('tests/fixtures/blue-600x300.heic'))
    await page.assertVisible(page.getByRole('button', { name: 'Delete', exact: true }))
    await page.setViewportSize({ width: 844, height: 390 })
    const archive = await saveFile(page)
    const { document } = inspectFanzineArchive(await archive.path())
    assert.include(Object.values(document.assets)[0], {
      mimeType: 'image/jpeg',
      naturalWidth: 600,
      naturalHeight: 300,
    })
  })

  test('fills a shape from a HEIF file with an empty media type', async ({ visit, route }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.getByRole('button', { name: 'Shape', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Circle', exact: true }).click()
    const [picker] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: 'Fill with image', exact: true }).click(),
    ])
    await picker.setFiles({
      name: 'fill.HEIF',
      mimeType: '',
      buffer: readFileSync(app.makePath('tests/fixtures/blue-600x300.heic')),
    })
    await page.assertVisible(page.getByText('fill.HEIF', { exact: true }))
  })

  test('continues the batch when the HEIC decoder rejects without calling back', async ({
    browserContext,
    visit,
    route,
  }) => {
    // Simulate libheif failing asynchronously inside display, after it accepted the image.
    await browserContext.route('**/*libheif-bundle*', (request) =>
      request.fulfill({
        contentType: 'text/javascript',
        body: `export default () => ({
          HeifDecoder: class {
            decode() {
              return [{
                is_primary: () => true,
                get_width: () => 1,
                get_height: () => 1,
                async display() { throw new RangeError('Decode failed') }
              }]
            }
          }
        })`,
      })
    )
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.getByTestId('image-file-input').setInputFiles([
      // Force the fallback even on browsers with native HEIC support.
      { name: 'failed.heic', mimeType: 'image/heic', buffer: Buffer.from('invalid') },
      {
        name: 'next.png',
        mimeType: 'image/png',
        buffer: readFileSync(app.makePath('tests/fixtures/blue-600x300.png')),
      },
    ])
    await page.assertVisible(page.getByText('next.png', { exact: true }))
    await page.assertVisible(page.getByText('Image not loaded', { exact: true }))
  })

  test('skips a damaged HEIC and continues importing the other photos in order', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const [picker] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: 'Choose photos', exact: true }).click(),
    ])
    const photo = readFileSync(app.makePath('tests/fixtures/blue-600x300.heic'))
    await picker.setFiles([
      { name: 'broken.heic', mimeType: 'image/heic', buffer: photo.subarray(0, 64) },
      {
        name: 'blue.png',
        mimeType: 'image/png',
        buffer: readFileSync(app.makePath('tests/fixtures/blue-600x300.png')),
      },
      { name: 'camera', mimeType: 'image/heif', buffer: photo },
    ])
    await page.assertVisible(page.getByText('Image not loaded', { exact: true }))
    await page.assertVisible(page.getByText('2 of 8 pages', { exact: true }))
    await page.assertVisible(page.getByText('camera', { exact: true }))
  })
})
