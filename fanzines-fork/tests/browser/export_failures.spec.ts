import { readFileSync } from 'node:fs'
import { inspectFanzineArchive } from '#tests/helpers/fanzine_inspect'
import { saveFile } from '#tests/helpers/save_menu'
import { downloadedLettering, lettering, orbitLettering } from '#tests/helpers/font_exports'
import { createZipArchive, readZipArchive } from '../../inertia/utils/zip.js'
import { test } from '@japa/runner'
import {
  reviewOrbit,
  failNextCanvasEncoding,
  openFailedBlankDownload,
} from '#tests/helpers/export_failures'

test.group('Export failures', () => {
  test('keeps the reviewed sheet when another file lacks its caption font', async (ctx) => {
    const { page, sheet } = await reviewOrbit(ctx)
    const previous = await sheet.getAttribute('src')
    const file = await orbitLettering()
    const entries = await readZipArchive(file.buffer)
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.keyboard.press('Control+o'),
    ])
    await chooser.setFiles({
      ...file,
      name: 'missing-caption.fanzine',
      buffer: Buffer.from(
        createZipArchive(entries.filter((entry) => !entry.name.endsWith('.otf')))
      ),
    })
    await page.assertVisible(
      page.getByText(
        'A bundled font is missing or could not be loaded. Try opening another copy.',
        { exact: true }
      )
    )
    ctx.assert.equal(await sheet.getAttribute('src'), previous)
    await page.assertNotExists(page.getByRole('dialog'))
  }).tags(['@font-exports'])

  test('keeps bundled lettering editable in a backup after a failed print download', async (ctx) => {
    const { page } = await reviewOrbit(ctx)
    await page.route('**/jspdf.js*', (request) => request.abort('connectionfailed'), { times: 1 })
    await page.getByRole('button', { name: 'Download A4 PDF', exact: true }).press('Enter')
    await page.assertVisible(page.getByRole('button', { name: 'Retry download', exact: true }))
    await page.getByRole('button', { name: 'Back to editing', exact: true }).click()
    await page.getByTestId('editor-file-menu').click()
    await page.getByRole('menuitem', { name: 'New fanzine', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'New fanzine', exact: true })
    const [backup] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: 'Download .fanzine backup', exact: true }).press('Enter'),
    ])
    const fresh = await ctx.browser.newContext({
      baseURL: `http://${process.env.HOST}:${process.env.PORT}`,
      viewport: { width: 1440, height: 900 },
    })
    ctx.cleanup(() => fresh.close())
    const reopened = await fresh.visit(ctx.route('localized.editor', { locale: 'en' }))
    reopened.setDefaultTimeout(10000)
    await reopened.getByTestId('fanzine-file-input').setInputFiles({
      name: backup.suggestedFilename(),
      mimeType: 'application/zip',
      buffer: readFileSync(await backup.path()),
    })
    await reopened.assertVisible(reopened.getByText('Opened Orbit', { exact: true }))
    const cover = reopened.getByTestId('active-page')
    const text = reopened.getByLabel('Edit the zine text', { exact: true })
    await cover.dblclick({ position: { x: 180, y: 125 } })
    await reopened.assertVisible(
      reopened.getByRole('button', { name: 'Font: Space Mono Bold', exact: true })
    )
    await text.fill('Nouvelle édition')
    await text.press('Control+Enter')

    // The rotated caption runs down the right side of the Orbit cover.
    const box = (await cover.boundingBox())!
    await cover.dblclick({ position: { x: box.width * 0.82, y: box.height * 0.8 } })
    await reopened.assertVisible(
      reopened.getByRole('button', { name: 'Font: Source Code Pro Regular', exact: true })
    )
    await text.fill('São Paulo')
    await text.press('Control+Enter')
    const edited = await saveFile(reopened)
    const { document } = inspectFanzineArchive(await edited.path())
    ctx.assert.deepEqual(
      document.pages[0].elements.map((element) => element.text),
      ['Nouvelle édition', 'São Paulo']
    )
  }).tags(['@font-exports'])

  test('retries a blocked PDF download with the bundled lettering by keyboard in {locale}')
    .with([
      {
        locale: 'en',
        failure: 'The export tools couldn’t load. Check your connection and try again.',
        ready: 'Your zine is ready',
        open: 'Opened Orbit',
        review: 'Review',
        action: 'Download A4 PDF',
        retry: 'Retry download',
        width: 1280,
      },
      {
        locale: 'es',
        failure:
          'No se pudieron cargar las herramientas de exportación. Comprueba tu conexión e inténtalo de nuevo.',
        ready: 'Tu fanzine está listo',
        open: 'Se abrió Orbit',
        review: 'Revisar',
        action: 'Descargar PDF A4',
        retry: 'Reintentar descarga',
        width: 390,
      },
      {
        locale: 'fr',
        failure:
          'Impossible de charger les outils d’export. Vérifiez votre connexion et réessayez.',
        ready: 'Votre fanzine est prêt',
        open: 'Orbit ouvert',
        review: 'Vérifier',
        action: 'Télécharger le PDF A4',
        retry: 'Réessayer',
        width: 844,
      },
      {
        locale: 'pt-br',
        failure:
          'Não foi possível carregar as ferramentas de exportação. Confira sua conexão e tente novamente.',
        ready: 'Seu fanzine está pronto',
        open: 'Orbit aberto',
        review: 'Revisar',
        action: 'Baixar PDF A4',
        retry: 'Tentar baixar de novo',
        width: 390,
      },
    ] as const)
    .run(async (ctx, row) => {
      const { assert } = ctx
      const { failure, action, retry, ready } = row
      const { page } = await reviewOrbit(ctx, row)
      await page.route('**/jspdf.js*', (request) => request.abort('connectionfailed'), { times: 1 })
      const downloads: string[] = []
      page.on('download', (file) => downloads.push(file.suggestedFilename()))
      await page.getByRole('button', { name: action, exact: true }).press('Enter')
      const alert = page.getByRole('alert')
      await page.assertText(alert, failure)
      await page.assertNotExists(page.getByRole('dialog'))
      assert.isEmpty(downloads)
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: retry, exact: true }).press('Enter'),
      ])
      assert.deepEqual(downloads, ['fanzine-a4.pdf'])
      const ink = lettering(await downloadedLettering(page, await download.path(), 'print'))
      assert.isBelow(ink.wrapped, 80)
      assert.closeTo(ink.captionInk, 3700, 850)
      await page.assertVisible(page.getByRole('dialog', { name: ready, exact: true }))
      await page.assertNotExists(alert)
    })
    .tags(['@font-exports'])

  test('asks for blank confirmation again on retry', async (ctx) => {
    const { page, alert, warning, retry } = await openFailedBlankDownload(ctx)
    await page.assertNotExists(page.getByText('Blank file downloaded', { exact: true }))
    await retry.click()
    await page.assertVisible(warning)
    await page.assertNotExists(alert)
    await page.assertVisible(
      warning.getByRole('button', { name: 'Download digital PDF', exact: true })
    )
  })

  test('clears a failed download when changing formats', async (ctx) => {
    const { page, alert } = await openFailedBlankDownload(ctx)
    await page.getByRole('radio', { name: 'Social carousel (ZIP)', exact: true }).check()
    await page.assertNotExists(alert)
    await page.assertVisible(
      page.getByRole('button', { name: 'Download ZIP (5 PNG)', exact: true })
    )
  })

  test('ignores a late {result} after editing and reopening review')
    .with([{ result: 'failure' }, { result: 'success' }])
    .run(async ({ visit, route, browserContext }, { result }) => {
      await browserContext.route('**/sw.js*', (request) => request.abort())
      const page = await visit(route('localized.editor', { locale: 'en' }))
      await page.setViewportSize({ width: 568, height: 320 })
      await page.getByRole('button', { name: '+ Text', exact: true }).click()
      await page.getByLabel('Edit the zine text', { exact: true }).fill('Cover')
      const review = page.getByRole('button', { name: 'Review', exact: true })
      await review.click()
      const resume = Promise.withResolvers<void>()
      await page.route('**/jspdf.js*', async (request) => {
        await resume.promise
        if (result === 'failure') return request.abort('connectionfailed')
        await request.continue()
      })
      const download = page.getByRole('button', { name: 'Download A4 PDF', exact: true })
      await Promise.all([page.waitForRequest('**/jspdf.js*'), download.click()])
      await page.getByRole('button', { name: 'Back to editing', exact: true }).click()
      await page.getByRole('button', { name: '+ Text', exact: true }).click()
      await page.getByLabel('Edit the zine text', { exact: true }).fill('Later edit')
      await review.click()
      await page.assertDisabled(download)
      const file = result === 'success' ? page.waitForEvent('download') : undefined
      resume.resolve()
      await file
      await page.assertNotDisabled(download)
      await page.assertNotExists(page.getByRole('alert'))
      await page.assertNotExists(page.getByRole('dialog'))
    })

  test('retries a failed {format} re-download from the dialog')
    .with([
      {
        width: 390,
        height: 844,
        format: 'Social carousel (ZIP)',
        action: 'Download ZIP (5 PNG)',
        ready: 'Your carousel ZIP is ready',
        file: 'carousel ZIP',
        sticker: 'ZIP downloaded',
        heading: 'Ready to post & share.',
        filename: 'fanzine-carousel.zip',
      },
      {
        width: 1280,
        height: 720,
        format: 'Digital PDF',
        action: 'Download digital PDF',
        ready: 'Your digital PDF is ready',
        file: 'PDF',
        sticker: 'Digital PDF downloaded',
        heading: 'Ready to read & share.',
        filename: 'fanzine-digital.pdf',
      },
    ])
    .run(
      async (
        { visit, route, assert },
        { width, height, format, action, ready, file, sticker, heading, filename }
      ) => {
        const page = await visit(route('localized.editor', { locale: 'en' }))
        await page.setViewportSize({ width, height })
        await page
          .getByRole('button', { name: width < 1024 ? '+ Text' : 'Text', exact: true })
          .first()
          .click()
        await page.getByLabel('Edit the zine text', { exact: true }).fill('Cover')
        await page.getByRole('button', { name: 'Review', exact: true }).click()
        await page.getByRole('radio', { name: format, exact: true }).check()
        const downloads: string[] = []
        page.on('download', (download) => downloads.push(download.suggestedFilename()))
        await Promise.all([
          page.waitForEvent('download'),
          page.getByRole('button', { name: action, exact: true }).click(),
        ])
        const dialog = page.getByRole('dialog')
        await page.assertVisible(page.getByRole('dialog', { name: ready, exact: true }))

        const successBadge = dialog.getByText(sticker, { exact: true })
        const successTitle = dialog.getByRole('heading', { name: heading, exact: true })
        await page.assertVisible(successBadge)
        await page.assertVisible(successTitle)

        await failNextCanvasEncoding(page)
        await dialog.getByRole('button', { name: 'Download again', exact: true }).press('Enter')
        const alert = dialog.getByRole('alert')
        await page.assertText(
          alert,
          `Couldn’t create the ${file}. Try again or choose another format.`
        )
        await page.assertElementsCount(page.getByRole('alert'), 1)
        await page.assertNotExists(page.getByRole('dialog', { name: ready, exact: true }))
        await page.assertNotExists(successBadge)
        await page.assertNotExists(successTitle)
        assert.deepEqual(downloads, [filename])
        await Promise.all([page.waitForEvent('download'), page.keyboard.press('Enter')])
        await page.assertVisible(successBadge)
        await page.assertNotExists(page.getByRole('alert'))
        assert.deepEqual(downloads, [filename, filename])
      }
    )
})
