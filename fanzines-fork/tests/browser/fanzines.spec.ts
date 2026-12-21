import { readFileSync, statSync } from 'node:fs'
import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import {
  applyDistinctPageColors,
  DIGITAL_LANDSCAPE_WIDTH_PT,
  DIGITAL_PAGE_COLORS,
  DIGITAL_PAGE_HEIGHT_PT,
  DIGITAL_PORTRAIT_WIDTH_PT,
  inspectPdf,
} from '#tests/helpers/pdf_inspect'
import {
  getCarouselSlidePageCenters,
  inspectZipPngArchive,
  SOCIAL_CAROUSEL_BACKDROP_HEX,
} from '#tests/helpers/zip_inspect'

test.group('Fanzines landing and locale switching', () => {
  test('drops homepage structured data when navigating to Pro', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.home', { locale: 'en' }))
    const metadata = page.locator('#fanzines-jsonld, #fanzines-graph-jsonld')
    assert.equal(await metadata.count(), 2)
    await page
      .getByRole('contentinfo')
      .getByRole('link', { name: 'Fanzines Pro', exact: true })
      .click()
    await page.assertPath(route('localized.pro_pages.show', { locale: 'en' }))
    await page.assertNotExists(metadata)
  })

  test('hydrates core pages without Vue hydration mismatches', async ({
    browserContext,
    route,
    assert,
  }) => {
    const routesToCheck = [
      route('home'),
      route('editor'),
      route('templates'),
      route('guide'),
      route('privacy'),
      route('terms'),
      route('sessions.create'),
      route('accounts.create'),
      route('localized.home', { locale: 'en' }),
      route('localized.editor', { locale: 'en' }),
    ]

    const warnings: string[] = []
    for (const target of routesToCheck) {
      const page = await browserContext.newPage()
      page.on('console', (msg) => {
        const text = msg.text()
        if (text.includes('Hydration') || text.includes('[Vue warn]') || msg.type() === 'error') {
          warnings.push(`[${target}] (${msg.type()}) ${text}`)
        }
      })
      page.on('pageerror', (err) => {
        warnings.push(`[${target}] (pageerror) ${err.message}`)
      })
      await page.goto(target, { waitUntil: 'load' })
      await page.waitForFunction('Boolean(document.getElementById("app")?.__vue_app__)')
      if (target.endsWith('/editor')) {
        await page.getByTestId('active-page').waitFor({ state: 'visible' })
      }
      await page.close()
    }

    assert.deepEqual(warnings, [])
  })

  test('renders the Spanish landing page at / and switches to English', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('home'))

    await page.assertPath(route('home'))
    await page.assertVisible(page.getByRole('link', { name: 'Crear mi fanzine', exact: true }))

    await page.getByRole('button', { name: 'Idioma: Español', exact: true }).first().click()
    await page.getByRole('menuitem', { name: 'English', exact: true }).click()

    await page.assertPath(route('localized.home', { locale: 'en' }))
    await page.assertVisible(page.getByRole('link', { name: 'Make my zine', exact: true }))
  })

  test('downloads a non-empty printable A4 PDF of the house zine from the home page', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.home', { locale: 'en' }))

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page
        .getByRole('group', { name: 'Issue 0', exact: true })
        .getByRole('button', { name: 'Download sample PDF', exact: true })
        .click(),
    ])
    const downloadPath = await download.path()

    assert.equal(download.suggestedFilename(), 'fanzines-issue-0-a4.pdf')
    assert.isNotNull(downloadPath)
    assert.isAbove(statSync(downloadPath!).size, 1000)
  })

  test('walks through the folding guide and opens the sample at its cover', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.home', { locale: 'en' }))
    await page.assertVisible(
      page.getByRole('heading', { name: 'One A4 sheet. Eight pages. Your zine.', exact: true })
    )
    await page.getByRole('button', { name: 'See how it folds', exact: true }).click()
    await page.assertVisible(
      page.getByRole('heading', { name: 'Print one side of the sheet.', exact: true })
    )
    await page.getByRole('button', { name: 'Fold the sheet', exact: true }).click()
    await page.assertVisible(
      page.getByRole('heading', { name: 'Crease eight panels.', exact: true })
    )
    await page.getByRole('button', { name: 'Cut', exact: true }).click()
    await page.assertVisible(
      page.getByRole('heading', { name: 'Cut along the orange line.', exact: true })
    )
    await page.getByRole('button', { name: 'Fold the booklet', exact: true }).click()
    await page.assertVisible(
      page.getByRole('heading', { name: 'Bring the pages together.', exact: true })
    )
    await page.getByRole('button', { name: 'Read sample', exact: true }).click()
    await page.assertVisible(page.getByText('Cover · page 1 of 8', { exact: true }))
  })

  test('enlarges the desktop sample, turns spreads and returns to the preview', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.home', { locale: 'en' }))
    const read = page.getByRole('button', { name: 'Read sample', exact: true })
    await read.click()
    await page.keyboard.press('ArrowRight')
    await page.assertVisible(page.getByText('Pages 2–3 of 8', { exact: true }))
    await page.getByRole('button', { name: 'Next spread', exact: true }).click()
    await page.assertVisible(page.getByText('Pages 4–5 of 8', { exact: true }))
    await page.getByRole('button', { name: 'Enlarge reader', exact: true }).click()
    const restore = page.getByRole('button', { name: 'Restore reader size', exact: true })
    await page.assertVisible(restore)
    await restore.press('End')
    await page.assertVisible(page.getByText('Back cover · page 8 of 8', { exact: true }))
    await page.keyboard.press('Escape')
    await page.assertVisible(page.getByRole('button', { name: 'Enlarge reader', exact: true }))
    await page.keyboard.press('Escape')
    await page.assertVisible(read)
  })

  test('reads single pages on mobile and keeps the selected page across resizes', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.home', { locale: 'en' }))
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: 'Read sample', exact: true }).click()
    const reader = page.getByRole('dialog', { name: 'Issue 0', exact: true })
    await page.assertTextContains(reader.getByRole('status'), 'Page 1 of 8')
    await reader.getByRole('article').click()
    await page.assertTextContains(reader.getByRole('status'), 'Page 2 of 8')
    await reader.getByRole('button', { name: 'Next page', exact: true }).click()
    await page.assertTextContains(reader.getByRole('status'), 'Page 3 of 8')
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.assertVisible(page.getByText('Pages 2–3 of 8', { exact: true }))
    await page.setViewportSize({ width: 390, height: 844 })
    await page.assertTextContains(reader.getByRole('status'), 'Page 3 of 8')
    await reader.getByRole('button', { name: 'See how it folds', exact: true }).click()
    const guide = page.getByRole('dialog', { name: 'How it folds', exact: true })
    await guide.getByRole('button', { name: 'Fold', exact: true }).click()
    await page.assertVisible(
      guide.getByRole('heading', { name: 'Crease eight panels.', exact: true })
    )
    await guide.getByRole('link', { name: 'Make my zine', exact: true }).click()
    await page.assertPath(route('localized.editor', { locale: 'en' }))
  })

  test('opens the localized folding link and switches languages from the phone menu', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('home') + '#como-se-dobla')
    await page.setViewportSize({ width: 390, height: 844 })
    const guide = page.getByRole('dialog', { name: 'Cómo se dobla', exact: true })
    await page.assertVisible(
      guide.getByRole('heading', { name: 'Marca ocho paneles.', exact: true })
    )
    await guide.getByRole('button', { name: 'Cerrar', exact: true }).click()
    await page.getByRole('button', { name: 'Menú', exact: true }).click()
    await page.getByRole('menuitem', { name: 'English', exact: true }).click()
    await page.assertPath(route('localized.home', { locale: 'en' }))
    await page.assertVisible(page.getByRole('button', { name: 'Read sample', exact: true }))
  })

  test('permanently redirects legacy localized paths and preserves query strings', async ({
    browserContext,
    assert,
  }) => {
    const redirects = [
      { from: '/es', to: '/' },
      { from: '/es/editor/', to: '/editor' },
      { from: '/plantillas?ref=gsc', to: '/templates?ref=gsc' },
      { from: '/fr/modeles', to: '/fr/templates' },
      { from: '/pt-br/modelos', to: '/pt-br/templates' },
      { from: '/en/how-to-make-a-zine', to: '/en/guide' },
      { from: '/es?ref=gsc', to: '/?ref=gsc' },
    ]

    for (const { from, to } of redirects) {
      const response = await browserContext.request.get(from, { maxRedirects: 0 })
      assert.equal(response.status(), 301, `Expected 301 for ${from}`)
      assert.equal(response.headers()['location'], to, `Unexpected redirect location for ${from}`)
    }
  })
})

test.group('Fanzines editor', () => {
  test('adds text and updates the filled page counter', async ({ visit, route }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.assertExists('link[data-zine-fonts="editor"][rel="stylesheet"]')

    await page.assertVisible(page.getByRole('button', { name: 'Text', exact: true }))
    await page.getByRole('button', { name: 'Text', exact: true }).click()

    const textInput = page.getByLabel('Edit the zine text', { exact: true })
    await page.assertVisible(textInput)
    await textInput.fill('Hello Zine')
    await textInput.press('Control+Enter')

    await page.assertNotVisible(textInput)
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
  })

  test('removes an empty text element when cleared and blurred', async ({ visit, route }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))

    await page.getByRole('button', { name: 'Text', exact: true }).click()

    const textInput = page.getByLabel('Edit the zine text', { exact: true })
    await page.assertVisible(textInput)
    await textInput.fill('   ')
    await page.getByRole('heading', { name: 'Front cover', exact: true }).click()

    await page.assertNotVisible(textInput)
    await page.assertVisible(page.getByText('0 of 8 pages', { exact: true }))
    await page.assertNotExists(page.getByRole('button', { name: 'Start blank', exact: true }))
  })

  test('adds a shape, sets a custom hex color, and deletes it with the keyboard', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))

    await page.getByRole('button', { name: 'Shape', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Rectangle', exact: true }).click()

    await page.assertVisible(
      page.getByTestId('inspector-breadcrumb').getByText('Rectangle', { exact: true })
    )
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))

    const customFillButton = page.getByRole('button', { name: 'Custom color', exact: true }).first()
    await customFillButton.click()

    const hexInput = page.getByLabel('Hex code', { exact: true })
    await page.assertVisible(hexInput)
    await hexInput.fill('#112233')
    await hexInput.press('Enter')

    await page.assertVisible(
      page.getByRole('button', { name: 'Custom color #112233, selected', exact: true })
    )

    await hexInput.press('Escape')
    await page.assertNotVisible(hexInput)

    await page.keyboard.press('Delete')
    await page.assertVisible(page.getByText('0 of 8 pages', { exact: true }))
  })

  test('drops a photo onto an empty desktop canvas and clears the intro for subsequent pages', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    await page
      .getByTestId('active-page')
      .drop({ files: app.makePath('tests/fixtures/blue-600x300.png') })
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    await page.getByTestId('page-tile-p1').click()
    await page.assertNotExists(page.getByRole('button', { name: 'Choose photos', exact: true }))
    await page.assertVisible(page.getByRole('button', { name: 'Image', exact: true }))
  })

  test('applies and restores the page background when adding and undoing a colored layout', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByRole('tab', { name: 'Layouts', exact: true }).click()
    await page
      .getByRole('button', { name: 'Add Manifesto cover to the front cover', exact: true })
      .click()
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))

    await page.getByRole('tab', { name: 'Page', exact: true }).click()
    const backgroundGroup = page.getByRole('radiogroup', {
      name: 'Page background color',
      exact: true,
    })

    assert.isTrue(
      await backgroundGroup.getByRole('radio', { name: 'Ink black', exact: true }).isChecked()
    )

    await page.getByRole('status').getByRole('button', { name: 'Undo', exact: true }).click()
    await page.assertVisible(page.getByText('0 of 8 pages', { exact: true }))
    assert.isTrue(
      await backgroundGroup.getByRole('radio', { name: 'White', exact: true }).isChecked()
    )
  })

  test('opens a whole-zine starter with its own texture and a fresh history', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page
      .getByTestId('editor-topbar')
      .getByRole('button', { name: 'Templates', exact: true })
      .click()
    const templatesDialog = page.getByRole('dialog', { name: '8-page starters', exact: true })
    await page.assertVisible(templatesDialog)
    await templatesDialog
      .getByRole('button', { name: 'Start with Mini-comic', exact: true })
      .click()

    await page.assertNotVisible(templatesDialog)
    await page.assertVisible(page.getByText('8 of 8 pages', { exact: true }))
    await page.assertVisible(page.getByText('Starter applied: Mini-comic', { exact: true }))

    const textureGroup = page.getByRole('radiogroup', { name: 'Page paper texture', exact: true })
    assert.isTrue(
      await textureGroup.getByRole('radio', { name: 'Newsprint', exact: true }).isChecked()
    )

    await page.assertDisabled(page.getByRole('button', { name: 'Undo', exact: true }))
    await page.keyboard.press('Control+z')
    await page.assertVisible(page.getByText('8 of 8 pages', { exact: true }))
  })

  test('keeps existing zine content when starter confirmation is canceled', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByRole('button', { name: 'Text', exact: true }).click()
    const textInput = page.getByLabel('Edit the zine text', { exact: true })
    await page.assertVisible(textInput)
    await textInput.fill('Existing cover note')
    await textInput.press('ControlOrMeta+Enter')
    await page.keyboard.press('Escape')

    await page
      .getByTestId('editor-topbar')
      .getByRole('button', { name: 'Templates', exact: true })
      .click()
    await page
      .getByRole('dialog', { name: '8-page starters', exact: true })
      .getByRole('button', { name: 'Start with Photo zine', exact: true })
      .click()

    const confirmDialog = page.getByRole('dialog', {
      name: 'Start a new fanzine with Photo zine?',
      exact: true,
    })
    await confirmDialog.getByRole('button', { name: 'Keep my zine', exact: true }).click()

    await page.assertNotVisible(confirmDialog)
    await page.getByTestId('active-page').dblclick({ position: { x: 180, y: 125 } })
    await page.assertVisible(textInput)
    await page.assertInputValue(textInput, 'Existing cover note')
  })

  test('starts from the new cover without the old page selection or Undo history', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByTestId('page-tile-p1').click()
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    const textInput = page.getByLabel('Edit the zine text', { exact: true })
    await page.assertVisible(textInput)
    await textInput.fill('Keep page one')
    await textInput.press('ControlOrMeta+Enter')
    await page.keyboard.press('Escape')

    await page
      .getByTestId('editor-topbar')
      .getByRole('button', { name: 'Templates', exact: true })
      .click()
    await page
      .getByRole('dialog', { name: '8-page starters', exact: true })
      .getByRole('button', { name: 'Start with Photo zine', exact: true })
      .click()

    const confirmDialog = page.getByRole('dialog', {
      name: 'Start a new fanzine with Photo zine?',
      exact: true,
    })
    await confirmDialog
      .getByRole('button', { name: 'Discard changes and start', exact: true })
      .click()
    await page.assertNotVisible(confirmDialog)
    await page.assertVisible(page.getByText('8 of 8 pages', { exact: true }))
    await page.assertVisible(page.getByText('Starter applied: Photo zine', { exact: true }))
    await page.assertDisabled(page.getByRole('button', { name: 'Undo', exact: true }))
    await page.assertVisible(page.getByRole('heading', { name: 'Front cover', exact: true }))
  })

  test('steps through review reader spreads with buttons, keyboard, and opens a clicked page for editing', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page.getByRole('button', { name: 'After folding', exact: true }).click()

    const previousButton = page.getByRole('button', { name: 'Previous spread', exact: true })
    const nextButton = page.getByRole('button', { name: 'Next spread', exact: true })

    await page.assertVisible(page.getByTestId('reader-page-front-cover'))
    await page.assertDisabled(previousButton)
    await page.assertNotDisabled(nextButton)

    await nextButton.click()
    await page.assertVisible(page.getByTestId('reader-page-p1'))
    await page.assertVisible(page.getByTestId('reader-page-p2'))
    await page.assertNotDisabled(previousButton)

    await page.keyboard.press('ArrowRight')
    await page.assertVisible(page.getByTestId('reader-page-p3'))
    await page.assertVisible(page.getByTestId('reader-page-p4'))

    await nextButton.click()
    await page.assertVisible(page.getByTestId('reader-page-p5'))
    await page.assertVisible(page.getByTestId('reader-page-p6'))

    await nextButton.click()
    await page.assertVisible(page.getByTestId('reader-page-back-cover'))
    await page.assertDisabled(nextButton)

    await page.keyboard.press('ArrowLeft')
    await page.assertVisible(page.getByTestId('reader-page-p5'))
    await page.assertVisible(page.getByTestId('reader-page-p6'))

    await page.getByRole('button', { name: 'Pages 3–4', exact: true }).click()
    await page.getByRole('button', { name: 'Edit page 4', exact: true }).click()
    await page.assertNotVisible(page.getByTestId('reader-preview'))
    await page.assertVisible(page.getByRole('heading', { name: 'Page 4', exact: true }))
  })

  test('turns review reader spreads on horizontal swipe without opening the editor', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page.getByRole('button', { name: 'After folding', exact: true }).click()

    const coverButton = page.getByTestId('reader-page-front-cover')
    await page.assertVisible(coverButton)

    // Swipe within the cover button: turns the page and suppresses the trailing edit click.
    await coverButton.dragTo(coverButton, {
      sourcePosition: { x: 180, y: 120 },
      targetPosition: { x: 40, y: 120 },
    })

    await page.assertVisible(page.getByTestId('reader-preview'))
    await page.assertVisible(page.getByTestId('reader-page-p1'))
    await page.assertVisible(page.getByTestId('reader-page-p2'))

    // Swipe that ends outside the reader stage (in the sidebar) still turns the spread.
    await page.getByTestId('reader-page-p1').dragTo(page.getByTestId('page-tile-p3'))

    await page.assertVisible(page.getByTestId('reader-preview'))
    await page.assertVisible(page.getByTestId('reader-page-p3'))
    await page.assertVisible(page.getByTestId('reader-page-p4'))
  })

  test('downloads an 8-page reading-order digital PDF with portrait pages in order', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await applyDistinctPageColors(page)
    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page
      .getByRole('radiogroup', { name: 'Export format', exact: true })
      .getByRole('radio', { name: 'Digital PDF', exact: true })
      .click()

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download digital PDF', exact: true }).click(),
    ])
    const downloadPath = await download.path()

    assert.equal(download.suggestedFilename(), 'fanzine-digital.pdf')
    assert.isNotNull(downloadPath)
    assert.isAbove(statSync(downloadPath!).size, 1000)

    const readyDialog = page.getByRole('dialog', { name: 'Your digital PDF is ready', exact: true })
    await page.assertVisible(readyDialog)

    const pdf = inspectPdf(downloadPath!)
    assert.equal(pdf.pageCount, 8)
    assert.lengthOf(pdf.pages, 8)

    for (const [index, pdfPage] of pdf.pages.entries()) {
      assert.equal(pdfPage.orientation, 'portrait')
      assert.closeTo(pdfPage.widthPt, DIGITAL_PORTRAIT_WIDTH_PT, 0.5)
      assert.closeTo(pdfPage.heightPt, DIGITAL_PAGE_HEIGHT_PT, 0.5)
      assert.lengthOf(pdfPage.images, 1)
      assert.closeTo(pdfPage.images[0].xPt, 0, 0.5)
      assert.equal(pdfPage.images[0].centerHex, DIGITAL_PAGE_COLORS[index].hex)
    }

    const [redownload] = await Promise.all([
      page.waitForEvent('download'),
      readyDialog.getByRole('button', { name: 'Download again', exact: true }).click(),
    ])
    assert.equal(redownload.suggestedFilename(), 'fanzine-digital.pdf')
    assert.equal(inspectPdf((await redownload.path())!).pageCount, 8)
  })

  test('downloads a 5-spread digital PDF with portrait covers and landscape interior spreads', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await applyDistinctPageColors(page)
    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page
      .getByRole('radiogroup', { name: 'Export format', exact: true })
      .getByRole('radio', { name: 'Digital PDF', exact: true })
      .click()

    await page
      .getByRole('group', { name: 'Digital PDF layout', exact: true })
      .getByRole('button', { name: '5 spreads', exact: true })
      .click()

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download digital PDF', exact: true }).click(),
    ])
    const downloadPath = await download.path()

    assert.equal(download.suggestedFilename(), 'fanzine-digital-spreads.pdf')
    assert.isNotNull(downloadPath)
    assert.isAbove(statSync(downloadPath!).size, 1000)

    const pdf = inspectPdf(downloadPath!)
    assert.equal(pdf.pageCount, 5)
    assert.lengthOf(pdf.pages, 5)
    assert.deepEqual(
      pdf.pages.map((pdfPage) => pdfPage.orientation),
      ['portrait', 'landscape', 'landscape', 'landscape', 'portrait']
    )

    const expectedSpreads = [
      { widthPt: DIGITAL_PORTRAIT_WIDTH_PT, colors: [DIGITAL_PAGE_COLORS[0].hex] },
      {
        widthPt: DIGITAL_LANDSCAPE_WIDTH_PT,
        colors: [DIGITAL_PAGE_COLORS[1].hex, DIGITAL_PAGE_COLORS[2].hex],
      },
      {
        widthPt: DIGITAL_LANDSCAPE_WIDTH_PT,
        colors: [DIGITAL_PAGE_COLORS[3].hex, DIGITAL_PAGE_COLORS[4].hex],
      },
      {
        widthPt: DIGITAL_LANDSCAPE_WIDTH_PT,
        colors: [DIGITAL_PAGE_COLORS[5].hex, DIGITAL_PAGE_COLORS[6].hex],
      },
      { widthPt: DIGITAL_PORTRAIT_WIDTH_PT, colors: [DIGITAL_PAGE_COLORS[7].hex] },
    ]

    for (const [index, expected] of expectedSpreads.entries()) {
      const pdfPage = pdf.pages[index]
      assert.closeTo(pdfPage.widthPt, expected.widthPt, 0.5)
      assert.closeTo(pdfPage.heightPt, DIGITAL_PAGE_HEIGHT_PT, 0.5)
      assert.lengthOf(pdfPage.images, expected.colors.length)
      assert.closeTo(pdfPage.images[0].xPt, 0, 0.5)
      assert.equal(pdfPage.images[0].centerHex, expected.colors[0])

      if (expected.colors.length === 2) {
        assert.closeTo(pdfPage.images[1].xPt, DIGITAL_PORTRAIT_WIDTH_PT, 0.5)
        assert.equal(pdfPage.images[1].centerHex, expected.colors[1])
      }
    }
  })

  test('steps through social carousel slides with arrows, pills, keyboard, and opens clicked page for editing', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page
      .getByRole('radiogroup', { name: 'Export format', exact: true })
      .getByRole('radio', { name: 'Social carousel (ZIP)', exact: true })
      .click()

    const previousButton = page.getByRole('button', { name: 'Previous slide', exact: true })
    const nextButton = page.getByRole('button', { name: 'Next slide', exact: true })

    await page.assertVisible(page.getByTestId('social-page-front-cover'))
    await page.assertVisible(page.getByText('01-cover.png', { exact: true }))
    await page.assertDisabled(previousButton)
    await page.assertNotDisabled(nextButton)

    await nextButton.click()
    await page.assertVisible(page.getByTestId('social-page-p1'))
    await page.assertVisible(page.getByTestId('social-page-p2'))
    await page.assertVisible(page.getByText('02-spread-1-2.png', { exact: true }))
    await page.assertNotDisabled(previousButton)

    await nextButton.click()
    await page.assertVisible(page.getByTestId('social-page-p3'))
    await page.assertVisible(page.getByTestId('social-page-p4'))
    await page.assertVisible(page.getByText('03-spread-3-4.png', { exact: true }))

    await nextButton.click()
    await page.assertVisible(page.getByTestId('social-page-p5'))
    await page.assertVisible(page.getByTestId('social-page-p6'))
    await page.assertVisible(page.getByText('04-spread-5-6.png', { exact: true }))

    await nextButton.click()
    await page.assertVisible(page.getByTestId('social-page-back-cover'))
    await page.assertVisible(page.getByText('05-back-cover.png', { exact: true }))
    await page.assertDisabled(nextButton)

    await previousButton.click()
    await page.assertVisible(page.getByText('04-spread-5-6.png', { exact: true }))

    const spreadOneTwoButton = page.getByRole('button', { name: 'Pages 1–2', exact: true })
    await spreadOneTwoButton.click()
    assert.equal(await spreadOneTwoButton.getAttribute('aria-pressed'), 'true')
    await page.assertVisible(page.getByText('02-spread-1-2.png', { exact: true }))

    await page.keyboard.press('ArrowRight')
    await page.assertVisible(page.getByText('03-spread-3-4.png', { exact: true }))

    await page.keyboard.press('ArrowLeft')
    await page.assertVisible(page.getByText('02-spread-1-2.png', { exact: true }))

    await page.getByRole('button', { name: 'Edit page 2', exact: true }).click()
    await page.assertVisible(page.getByRole('heading', { name: 'Page 2', exact: true }))
    await page.assertNotVisible(page.getByTestId('social-preview'))
  })

  test('turns social carousel slides on horizontal swipe without leaving review', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page
      .getByRole('radiogroup', { name: 'Export format', exact: true })
      .getByRole('radio', { name: 'Social carousel (ZIP)', exact: true })
      .click()

    await page.getByTestId('social-page-front-cover').dragTo(page.getByTestId('page-tile-p1'))

    await page.assertVisible(page.getByTestId('social-preview'))
    await page.assertVisible(page.getByTestId('social-page-p1'))
    await page.assertVisible(page.getByTestId('social-page-p2'))
    await page.assertVisible(page.getByText('02-spread-1-2.png', { exact: true }))

    await page.getByTestId('social-slide-filename').dragTo(page.getByTestId('page-tile-p1'))
    await page.assertVisible(page.getByTestId('social-page-p1'))
    await page.assertVisible(page.getByText('02-spread-1-2.png', { exact: true }))
  })

  test('downloads a 4:5 social carousel ZIP containing 5 valid 1080x1350 PNG slides in reading order', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await applyDistinctPageColors(page)
    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page
      .getByRole('radiogroup', { name: 'Export format', exact: true })
      .getByRole('radio', { name: 'Social carousel (ZIP)', exact: true })
      .click()

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download ZIP (5 PNG)', exact: true }).click(),
    ])
    const downloadPath = await download.path()

    assert.equal(download.suggestedFilename(), 'fanzine-carousel.zip')
    assert.isNotNull(downloadPath)
    assert.isAbove(statSync(downloadPath!).size, 1000)

    await page.assertVisible(
      page.getByRole('dialog', { name: 'Your carousel ZIP is ready', exact: true })
    )

    const archive = inspectZipPngArchive(downloadPath!)
    const slideCenters = getCarouselSlidePageCenters('4:5')
    const expectedPageColors = [
      [DIGITAL_PAGE_COLORS[0].hex],
      [DIGITAL_PAGE_COLORS[1].hex, DIGITAL_PAGE_COLORS[2].hex],
      [DIGITAL_PAGE_COLORS[3].hex, DIGITAL_PAGE_COLORS[4].hex],
      [DIGITAL_PAGE_COLORS[5].hex, DIGITAL_PAGE_COLORS[6].hex],
      [DIGITAL_PAGE_COLORS[7].hex],
    ]

    assert.equal(archive.entryCount, 5)
    assert.deepEqual(
      archive.entries.map((entry) => entry.name),
      [
        '01-cover.png',
        '02-spread-1-2.png',
        '03-spread-3-4.png',
        '04-spread-5-6.png',
        '05-back-cover.png',
      ]
    )

    for (const [index, entry] of archive.entries.entries()) {
      assert.isTrue(entry.crcValid)
      assert.equal(entry.width, 1080)
      assert.equal(entry.height, 1350)
      assert.isAbove(entry.size, 1000)
      assert.equal(entry.samplePixel(8, 8), SOCIAL_CAROUSEL_BACKDROP_HEX.studio)
      assert.deepEqual(
        slideCenters[index].map((point) => entry.samplePixel(point.x, point.y)),
        expectedPageColors[index]
      )
    }
  })

  test('renders a 1:1 social carousel ZIP with the selected paper backdrop color', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByRole('tab', { name: 'Layouts', exact: true }).click()
    await page
      .getByRole('button', { name: 'Add Classic cover to the front cover', exact: true })
      .click()
    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page
      .getByRole('radiogroup', { name: 'Export format', exact: true })
      .getByRole('radio', { name: 'Social carousel (ZIP)', exact: true })
      .click()

    await page
      .getByRole('group', { name: 'Slide ratio', exact: true })
      .getByRole('button', { name: '1:1', exact: true })
      .click()
    await page
      .getByRole('group', { name: 'Backdrop', exact: true })
      .getByRole('button', { name: 'Paper', exact: true })
      .click()

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download ZIP (5 PNG)', exact: true }).click(),
    ])
    const downloadPath = await download.path()

    assert.equal(download.suggestedFilename(), 'fanzine-carousel.zip')
    assert.isNotNull(downloadPath)

    const archive = inspectZipPngArchive(downloadPath!)
    assert.equal(archive.entryCount, 5)

    for (const entry of archive.entries) {
      assert.isTrue(entry.crcValid)
      assert.equal(entry.width, 1080)
      assert.equal(entry.height, 1080)
      assert.equal(entry.samplePixel(8, 8), SOCIAL_CAROUSEL_BACKDROP_HEX.paper)
    }

    const readyDialog = page.getByRole('dialog', {
      name: 'Your carousel ZIP is ready',
      exact: true,
    })
    await page.assertVisible(readyDialog)
    const [redownload] = await Promise.all([
      page.waitForEvent('download'),
      readyDialog.getByRole('button', { name: 'Download again', exact: true }).click(),
    ])
    assert.equal(redownload.suggestedFilename(), 'fanzine-carousel.zip')
    assert.equal(inspectZipPngArchive((await redownload.path())!).entryCount, 5)
  })

  test('keeps the selected social format, aspect ratio, and backdrop after leaving review and resizing across the breakpoint', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page.assertVisible(page.getByTestId('sheet-preview'))

    const socialOption = page
      .getByRole('radiogroup', { name: 'Export format', exact: true })
      .getByRole('radio', { name: 'Social carousel (ZIP)', exact: true })
    await socialOption.click()

    const squareButton = page
      .getByRole('group', { name: 'Slide ratio', exact: true })
      .getByRole('button', { name: '1:1', exact: true })
    await squareButton.click()

    const paperBackdropButton = page
      .getByRole('group', { name: 'Backdrop', exact: true })
      .getByRole('button', { name: 'Paper', exact: true })
    await paperBackdropButton.click()

    await page.getByRole('button', { name: 'Back to editing', exact: true }).click()
    await page.assertVisible(page.getByRole('heading', { name: 'Front cover', exact: true }))

    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page.assertVisible(page.getByTestId('social-preview'))
    assert.isTrue(await socialOption.isChecked())
    assert.equal(await squareButton.getAttribute('aria-pressed'), 'true')
    assert.equal(await paperBackdropButton.getAttribute('aria-pressed'), 'true')

    await page.setViewportSize({ width: 800, height: 900 })
    await page.assertVisible(squareButton)
    assert.isTrue(await socialOption.isChecked())
    assert.equal(await squareButton.getAttribute('aria-pressed'), 'true')
    assert.equal(await paperBackdropButton.getAttribute('aria-pressed'), 'true')
  })

  test('defaults new text ink to white on a dark page background', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page
      .getByRole('radiogroup', { name: 'Page background color', exact: true })
      .getByRole('radio', { name: 'Ink black', exact: true })
      .click({ force: true })

    await page.getByRole('button', { name: 'Text', exact: true }).click()
    await page.keyboard.press('ControlOrMeta+Enter')

    const whiteSwatch = page
      .getByRole('radiogroup', { name: 'Text color', exact: true })
      .getByRole('radio', { name: 'White', exact: true })
    assert.isTrue(await whiteSwatch.isChecked())
  })

  test('applies a page background color and paper texture to all pages', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    const applyAllButton = page.getByRole('button', { name: 'Apply to all pages', exact: true })
    await page.assertDisabled(applyAllButton)

    await page
      .getByRole('radiogroup', { name: 'Page background color', exact: true })
      .getByRole('radio', { name: 'Ink black', exact: true })
      .click({ force: true })
    await page
      .getByRole('radiogroup', { name: 'Page paper texture', exact: true })
      .getByRole('radio', { name: 'Kraft', exact: true })
      .click({ force: true })

    await page.assertVisible(page.getByTestId('page-tile-front-cover').locator('canvas'))
    await page.assertNotDisabled(applyAllButton)

    await applyAllButton.click()

    await page.assertDisabled(applyAllButton)
    await page.assertVisible(page.getByTestId('page-tile-p1').locator('canvas'))
  })

  test('opens mobile menus, preserves drawer on inner Escape, and closes drawer cleanly', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 360, height: 700 })

    const shapeTrigger = page.getByRole('button', { name: '+ Shape', exact: true })
    await page.assertVisible(shapeTrigger)
    await shapeTrigger.click()

    const circleItem = page.getByRole('menuitem', { name: 'Circle', exact: true })
    await page.assertVisible(circleItem)
    await circleItem.click()

    await page.assertVisible(page.getByText('Circle', { exact: true }))

    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    const settingsDialog = page.getByRole('dialog', { name: 'Settings', exact: true })
    await page.assertVisible(settingsDialog)

    await settingsDialog.getByRole('button', { name: 'Custom color', exact: true }).first().click()
    const hexInput = settingsDialog.getByLabel('Hex code', { exact: true })
    await page.assertVisible(hexInput)

    await hexInput.press('Escape')
    await page.assertNotVisible(hexInput)
    await page.assertVisible(settingsDialog)

    await page.keyboard.press('Escape')
    await page.assertNotVisible(settingsDialog)

    await page.getByRole('button', { name: 'Delete', exact: true }).click()

    await page.getByRole('button', { name: 'Page layouts', exact: true }).click()
    const layoutsDialog = page.getByRole('dialog', { name: 'Layouts', exact: true })
    await page.assertVisible(layoutsDialog)
    await page.assertVisible(
      layoutsDialog.getByRole('tab', { name: 'Layouts', exact: true, selected: true })
    )

    await page.keyboard.press('Escape')
    await page.assertNotVisible(layoutsDialog)
  })

  test('exports a PDF with a filtered image', async ({ visit, route, assert }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const fixturePath = app.makePath('tests/fixtures/blue-600x300.png')

    const fileChooserPromise = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Choose photos', exact: true }).click()
    const fileChooser = await fileChooserPromise
    await fileChooser.setFiles(fixturePath)

    await page
      .getByRole('radiogroup', { name: 'Image filter', exact: true })
      .getByRole('radio', { name: 'Risograph', exact: true })
      .click({ force: true })

    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page.assertVisible(page.getByTestId('sheet-preview').locator('img'))

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download A4 PDF', exact: true }).click(),
    ])
    const downloadPath = await download.path()

    assert.equal(download.suggestedFilename(), 'fanzine-a4.pdf')
    assert.isNotNull(downloadPath)
    assert.isAbove(statSync(downloadPath!).size, 1000)
  })

  test('fills a circle with an image, allows removing its border, and restores a border when the image is removed', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const fixturePath = app.makePath('tests/fixtures/blue-600x300.png')

    await page.getByRole('button', { name: 'Shape', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Circle', exact: true }).click()
    await page.assertVisible(
      page.getByTestId('inspector-breadcrumb').getByText('Circle', { exact: true })
    )

    const fileChooserPromise = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Fill with image', exact: true }).click()
    const fileChooser = await fileChooserPromise
    await fileChooser.setFiles(fixturePath)

    await page.assertVisible(page.getByText('blue-600x300.png', { exact: true }))

    const noBorderRadio = page
      .getByRole('radiogroup', { name: 'Border color', exact: true })
      .getByRole('radio', { name: 'No border', exact: true })
    assert.isFalse(await noBorderRadio.isDisabled())
    await noBorderRadio.click({ force: true })
    assert.isTrue(await noBorderRadio.isChecked())

    await page.getByRole('button', { name: 'Remove image', exact: true }).click()
    await page.assertVisible(page.getByRole('button', { name: 'Fill with image', exact: true }))
    assert.isFalse(await noBorderRadio.isChecked())
  })

  test('replaces a shape image fill with a solid color fill', async ({ visit, route, assert }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const fixturePath = app.makePath('tests/fixtures/blue-600x300.png')

    await page.getByRole('button', { name: 'Shape', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Rectangle', exact: true }).click()

    const fileChooserPromise = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Fill with image', exact: true }).click()
    const fileChooser = await fileChooserPromise
    await fileChooser.setFiles(fixturePath)

    await page.assertVisible(page.getByRole('button', { name: 'Replace image', exact: true }))

    const orangeFillRadio = page
      .getByRole('radiogroup', { name: 'Shape fill', exact: true })
      .getByRole('radio', { name: 'Orange', exact: true })
    await orangeFillRadio.click({ force: true })

    assert.isTrue(await orangeFillRadio.isChecked())
    await page.assertVisible(page.getByRole('button', { name: 'Fill with image', exact: true }))
    await page.assertNotVisible(page.getByRole('radiogroup', { name: 'Image filter', exact: true }))
  })

  test('fills a shape when dropping a single image file onto it on the canvas', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const fixturePath = app.makePath('tests/fixtures/blue-600x300.png')
    const fixtureBytes = Array.from(readFileSync(fixturePath))

    await page.getByRole('button', { name: 'Shape', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Rectangle', exact: true }).click()
    await page.assertVisible(
      page.getByTestId('inspector-breadcrumb').getByText('Rectangle', { exact: true })
    )

    // Drop the PNG onto the center of the active page, where the new rectangle sits.
    const activePage = page.getByTestId('active-page')
    const box = await activePage.boundingBox()
    if (!box) throw new Error('Expected active page bounding box')

    const centerX = box.x + box.width / 2
    const centerY = box.y + box.height / 2

    const dataTransfer = await page.evaluateHandle((bytes: number[]) => {
      const BrowserDataTransfer = (
        globalThis as unknown as {
          DataTransfer: new () => { items: { add: (file: File) => void } }
        }
      ).DataTransfer
      const dt = new BrowserDataTransfer()
      const file = new File([new Uint8Array(bytes)], 'blue-600x300.png', { type: 'image/png' })
      dt.items.add(file)
      return dt
    }, fixtureBytes)

    await activePage.dispatchEvent('dragenter', {
      dataTransfer,
      clientX: centerX,
      clientY: centerY,
    })
    await activePage.dispatchEvent('dragover', {
      dataTransfer,
      clientX: centerX,
      clientY: centerY,
    })
    await activePage.dispatchEvent('drop', {
      dataTransfer,
      clientX: centerX,
      clientY: centerY,
    })

    await page.assertVisible(
      page.getByTestId('inspector-breadcrumb').getByText('Rectangle', { exact: true })
    )
    await page.assertVisible(page.getByText('blue-600x300.png', { exact: true }))
    await page.assertVisible(page.getByRole('button', { name: 'Replace image', exact: true }))
  })

  test('exports a PDF containing an image-filled shape', async ({ visit, route, assert }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const fixturePath = app.makePath('tests/fixtures/blue-600x300.png')

    await page.getByRole('button', { name: 'Shape', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Circle', exact: true }).click()

    const fileChooserPromise = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Fill with image', exact: true }).click()
    const fileChooser = await fileChooserPromise
    await fileChooser.setFiles(fixturePath)

    await page.assertVisible(page.getByText('blue-600x300.png', { exact: true }))

    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page
      .getByRole('radiogroup', { name: 'Export format', exact: true })
      .getByRole('radio', { name: 'Digital PDF', exact: true })
      .click()

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download digital PDF', exact: true }).click(),
    ])
    const downloadPath = await download.path()

    assert.equal(download.suggestedFilename(), 'fanzine-digital.pdf')
    assert.isNotNull(downloadPath)

    // The centered circle on front-cover carries the solid blue fixture; page 1 stays white.
    const pdf = inspectPdf(downloadPath!)
    assert.equal(pdf.pageCount, 8)
    assert.equal(pdf.pages[0].images[0]?.centerHex, '#2f5bea')
    assert.equal(pdf.pages[1].images[0]?.centerHex, '#ffffff')
  })

  test('filters page layouts by category chip in the inspector Layouts tab', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByRole('tab', { name: 'Layouts', exact: true }).click()

    const coversChip = page.getByTestId('layout-category-covers')
    const visualChip = page.getByTestId('layout-category-visual')
    const paperChip = page.getByTestId('layout-category-paper')

    assert.equal(await coversChip.getAttribute('aria-pressed'), 'true')
    await page.assertVisible(
      page.getByRole('button', { name: 'Add Classic cover to the front cover', exact: true })
    )

    await visualChip.click()
    assert.equal(await visualChip.getAttribute('aria-pressed'), 'true')
    await page.assertVisible(
      page.getByRole('button', { name: 'Add Photo & caption to the front cover', exact: true })
    )
    await page.assertNotExists(
      page.getByRole('button', { name: 'Add Classic cover to the front cover', exact: true })
    )

    await paperChip.click()
    assert.equal(await paperChip.getAttribute('aria-pressed'), 'true')
    await page.assertVisible(
      page.getByRole('button', { name: 'Add Lined to the front cover', exact: true })
    )
  })

  test('preserves typed text when changing font and color in the focused text-editing inspector', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByRole('button', { name: 'Text', exact: true }).click()
    const textInput = page.getByLabel('Edit the zine text', { exact: true })
    await page.assertVisible(textInput)

    const breadcrumb = page.getByTestId('inspector-breadcrumb')
    await page.assertVisible(breadcrumb.getByText('Editing text', { exact: true }))
    await page.assertVisible(page.getByText('Font (26 curated)', { exact: true }))

    await textInput.fill('Zine live draft')

    await page.getByRole('button', { name: /^Font:/ }).click()
    await page.getByRole('option', { name: 'Anton', exact: true }).click()

    await page.assertVisible(textInput)
    await page.assertInputValue(textInput, 'Zine live draft')

    const orangeSwatch = page
      .getByRole('radiogroup', { name: 'Text color', exact: true })
      .getByRole('radio', { name: 'Orange', exact: true })
    await orangeSwatch.click({ force: true })

    await page.assertVisible(textInput)
    await page.assertInputValue(textInput, 'Zine live draft')

    await breadcrumb.getByRole('button', { name: 'Back to the front cover', exact: true }).click()
    await page.assertNotVisible(textInput)
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))

    await page.getByTestId('active-page').dblclick({ position: { x: 180, y: 125 } })
    await page.assertVisible(textInput)
    await page.assertInputValue(textInput, 'Zine live draft')
    await page.assertVisible(page.getByRole('button', { name: 'Font: Anton', exact: true }))
    assert.isTrue(await orangeSwatch.isChecked())
  })

  test('does not delete text on Backspace from inspector controls and reverts draft on Escape', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByRole('button', { name: 'Text', exact: true }).click()
    const textInput = page.getByLabel('Edit the zine text', { exact: true })
    await page.assertVisible(textInput)
    await textInput.fill('Temporary draft')

    await page.getByRole('button', { name: /^Font:/ }).click()
    await page.getByRole('option', { name: 'Anton', exact: true }).click()

    const fontTrigger = page.getByRole('button', { name: 'Font: Anton', exact: true })
    await fontTrigger.press('Backspace')

    await page.assertVisible(textInput)
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))

    await fontTrigger.press('Escape')

    await page.assertNotVisible(textInput)
    await page.assertVisible(
      page.getByTestId('inspector-breadcrumb').getByText('Text', { exact: true })
    )

    await page.getByTestId('active-page').dblclick({ position: { x: 180, y: 125 } })
    await page.assertVisible(textInput)
    await page.assertInputValue(textInput, 'Type here')
  })

  test('starts a title on a landscape phone and keeps it editable after rotation', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 844, height: 390 })
    await page.getByRole('button', { name: '+ Text', exact: true }).click()
    const title = page.getByLabel('Edit the zine text', { exact: true })
    await title.fill('First edition')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.assertInputValue(title, 'First edition')
  })

  test('opens the templates modal from the empty canvas button and applies a starter', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByRole('button', { name: 'Use a template', exact: true }).click()
    const templatesDialog = page.getByRole('dialog', { name: '8-page starters', exact: true })
    await page.assertVisible(templatesDialog)

    await templatesDialog
      .getByRole('button', { name: 'Start with Mini-comic', exact: true })
      .click()
    await page.assertNotVisible(templatesDialog)
    await page.assertVisible(page.getByText('8 of 8 pages', { exact: true }))
  })

  test('adds elements from the floating canvas dock and hides the dock while editing text', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByRole('button', { name: 'Start blank', exact: true }).click()
    const dock = page.getByTestId('canvas-add-dock')
    await page.assertVisible(dock)
    await page.assertVisible(dock.getByRole('button', { name: 'Text', exact: true }))
    await page.assertVisible(dock.getByRole('button', { name: 'Image', exact: true }))
    await page.assertVisible(dock.getByRole('button', { name: 'Shape', exact: true }))

    await dock.getByRole('button', { name: 'Text', exact: true }).click()
    const textInput = page.getByLabel('Edit the zine text', { exact: true })
    await page.assertVisible(textInput)
    await page.assertNotVisible(dock)

    await textInput.fill('Dock title')
    await textInput.press('ControlOrMeta+Enter')
    await page.assertVisible(dock)

    await dock.getByRole('button', { name: 'Shape', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Circle', exact: true }).click()
    await page.assertVisible(
      page.getByTestId('inspector-breadcrumb').getByText('Circle', { exact: true })
    )
  })

  test('shows the rotated top row explanation and active page position in sidebar sheet view', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByRole('button', { name: 'Sheet', exact: true }).click()

    const rotationNote = page.getByTestId('sheet-rotation-note')
    await page.assertVisible(rotationNote.getByText('Top row is rotated', { exact: true }))

    const activePosition = page.getByTestId('sheet-active-position')
    await page.assertVisible(activePosition.getByText('Editing · Front cover', { exact: true }))
    await page.assertVisible(activePosition.getByText('Bottom row, center-left', { exact: true }))

    await page.getByRole('button', { name: 'Page 3', exact: true }).click()
    await page.assertVisible(activePosition.getByText('Editing · Page 3', { exact: true }))
    await page.assertVisible(activePosition.getByText('Top row, right', { exact: true }))
  })
})

test.group('Fanzines templates landing page', () => {
  test('filters templates by category and restores all templates on the templates page', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.templates', { locale: 'en' }))
    await page.setViewportSize({ width: 375, height: 667 })
    const featured = page.getByRole('heading', {
      name: 'The homepage zine, ready for you to remix.',
      exact: true,
    })

    await page.assertVisible(page.getByTestId('template-card-blank'))
    await page.assertVisible(page.getByTestId('template-card-photo-zine'))
    await page.assertVisible(page.getByTestId('template-card-mini-comic'))

    const drawingTab = page.getByTestId('filter-tab-drawing')
    await drawingTab.click()

    assert.equal(await drawingTab.getAttribute('aria-pressed'), 'true')
    await page.assertNotExists(featured)
    await page.assertVisible(page.getByTestId('template-card-mini-comic'))
    await page.assertVisible(page.getByTestId('template-card-kids-zine'))
    await page.assertNotExists(page.getByTestId('template-card-photo-zine'))
    await page.assertNotExists(page.getByTestId('template-card-blank'))

    await page.getByTestId('filter-tab-all').click()
    await page.assertVisible(featured)
    await page.assertVisible(page.getByTestId('template-card-blank'))
    await page.assertVisible(page.getByTestId('template-card-photo-zine'))

    const miniComicCard = page.getByTestId('template-card-mini-comic')
    const interiorTab = miniComicCard.getByRole('button', { name: 'Pages 2–3', exact: true })
    await interiorTab.click()
    assert.equal(await interiorTab.getAttribute('aria-pressed'), 'true')
    await page.assertVisible(miniComicCard.getByText('Page 2', { exact: true }))
    await page.assertVisible(miniComicCard.getByText('Page 3', { exact: true }))
  })

  test('preloads a new multi-color starter template with image-filled shapes and exports a PDF', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.templates', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page
      .getByRole('link', { name: 'Use Recipe zine template in the editor', exact: true })
      .click()

    await page.assertPath(route('localized.editor', { locale: 'en' }))
    await page.assertQueryString({ template: 'recipe-zine' })
    await page.assertVisible(page.getByText('8 of 8 pages', { exact: true }))
    await page.assertVisible(page.getByText('Starter applied: Recipe zine', { exact: true }))

    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page.assertVisible(page.getByRole('heading', { name: 'Review', exact: true }))

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download A4 PDF', exact: true }).click(),
    ])
    const downloadPath = await download.path()

    assert.isNotNull(downloadPath)
    assert.isAbove(statSync(downloadPath!).size, 5000)
  })

  test('opens the house zine from the /templates featured banner into the editor', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.templates', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByRole('link', { name: 'Use this template', exact: true }).click()

    await page.assertPath(route('localized.editor', { locale: 'en' }))
    await page.assertQueryString({ template: 'house' })
    await page.assertVisible(page.getByText('8 of 8 pages', { exact: true }))
    await page.assertVisible(
      page.getByText('Starter applied: A zine about making zines', { exact: true })
    )
  })

  test('a discarded starter does not return when opening another template from /templates', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.templates', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page
      .getByRole('link', { name: 'Use Mini-comic template in the editor', exact: true })
      .click()
    await page.assertVisible(page.getByText('8 of 8 pages', { exact: true }))

    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await page.goBack()
    await page.getByRole('button', { name: 'Discard changes', exact: true }).click()
    await page.assertPath(route('localized.templates', { locale: 'en' }))

    await page
      .getByRole('link', { name: 'Use Photo zine template in the editor', exact: true })
      .click()
    await page.assertPath(route('localized.editor', { locale: 'en' }))
    await page.assertQueryString({ template: 'photo-zine' })
    await page.assertVisible(page.getByText('Starter applied: Photo zine', { exact: true }))
    await page.assertNotExists(page.getByRole('dialog'))
  })

  test('downloads a non-empty blank printable A4 folding template PDF', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.templates', { locale: 'en' }))

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download blank A4 PDF', exact: true }).click(),
    ])
    const downloadPath = await download.path()

    assert.equal(download.suggestedFilename(), 'fanzine-template-a4.pdf')
    assert.isNotNull(downloadPath)
    assert.isAbove(statSync(downloadPath!).size, 1000)
  })
})
