import { downloadByShortcut, saveFile } from '#tests/helpers/save_menu'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, truncateSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from '@japa/runner'
import { discardLocalDraft } from '#tests/helpers/draft_backup'
import app from '@adonisjs/core/services/app'
import {
  createMinimalFanzineArchiveBytes,
  inspectFanzineArchive,
} from '#tests/helpers/fanzine_inspect'
import { inspectPdf } from '#tests/helpers/pdf_inspect'

test.group('Fanzines .fanzine export and import', () => {
  test('keeps the active title when a file exceeds 100 MiB', async ({ visit, route, cleanup }) => {
    const dir = mkdtempSync(join(tmpdir(), 'fanzine-limit-'))
    cleanup(() => rmSync(dir, { recursive: true, force: true }))
    const incoming = join(dir, 'too-large.fanzine')
    writeFileSync(incoming, '')
    truncateSync(incoming, 100 * 1024 * 1024 + 1)
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const title = page.getByLabel('Fanzine title', { exact: true })
    await title.fill('Keep the original')
    await page.getByTestId('fanzine-file-input').setInputFiles(incoming)
    await page.assertVisible(
      page.getByText('This file exceeds the maximum supported archive size.', { exact: true })
    )
    await page.assertInputValue(title, 'Keep the original')
  })

  test('can download again before switching files and still cancel the switch', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const title = page.getByLabel('Fanzine title', { exact: true })
    await title.fill('Keep this edition')
    await Promise.all([page.waitForEvent('download'), downloadByShortcut(page)])
    await page.getByTestId('fanzine-file-input').setInputFiles({
      name: 'other.fanzine',
      mimeType: 'application/zip',
      buffer: Buffer.from(
        createMinimalFanzineArchiveBytes({ title: 'Other', coverText: 'Other cover' })
      ),
    })
    const dialog = page.getByRole('dialog', { name: 'Open Other in this tab?', exact: true })
    const again = dialog.getByRole('button', { name: 'Download again', exact: true })
    await page.assertVisible(again)
    const [backup] = await Promise.all([page.waitForEvent('download'), again.click()])
    assert.equal(inspectFanzineArchive(await backup.path()).manifest.title, 'Keep this edition')
    await dialog.getByRole('button', { name: 'Keep my zine', exact: true }).click()
    await page.assertInputValue(title, 'Keep this edition')
  })

  test('reopens the complete editable file in a fresh {device} browser')
    .with([
      { device: 'desktop', width: 1440 },
      { device: 'phone', width: 390 },
    ])
    .run(async ({ browser, visit, route, assert, cleanup }, { width }) => {
      const editor = route('localized.editor', { locale: 'en' })
      const page = await visit(
        route('localized.editor', { locale: 'en' }, { qs: { template: 'photo-zine' } })
      )
      const viewport = { width, height: 844 }
      await page.setViewportSize(viewport)
      await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
      if (width === 390) {
        await page.getByTestId('editor-file-menu').click()
        await page
          .getByRole('menuitem', { name: 'Rename fanzine Untitled fanzine', exact: true })
          .click()
      }
      await page.getByLabel('Fanzine title', { exact: true }).fill('Morning light')
      if (width === 390) await page.getByRole('button', { name: 'Save name', exact: true }).click()
      const photo = app.makePath('tests/fixtures/blue-600x300.png')
      await page.getByTestId('image-file-input').setInputFiles(photo)
      if (width === 390) {
        await page.assertVisible(page.getByRole('button', { name: 'Delete', exact: true }))
        await page.keyboard.press('Escape')
      } else {
        await page.assertVisible(page.getByText('blue-600x300.png', { exact: true }))
      }
      await page.getByRole('button', { name: 'Review', exact: true }).click()
      await page.getByRole('switch', { name: 'Cut and fold guides', exact: true }).click()
      await page.getByRole('button', { name: 'Back to editing', exact: true }).click()
      await page
        .getByRole('button', { name: width === 390 ? '+ Text' : 'Text', exact: true })
        .click()
      const text = page.getByLabel('Edit the zine text', { exact: true })
      await text.fill('Written just before download')
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        downloadByShortcut(page),
      ])
      const fresh = await browser.newContext({
        baseURL: `http://${process.env.HOST}:${process.env.PORT}`,
        viewport,
      })
      cleanup(() => fresh.close())
      const reopened = await fresh.visit(editor)
      await reopened.getByTestId('fanzine-file-input').setInputFiles({
        name: download.suggestedFilename(),
        mimeType: 'application/zip',
        buffer: readFileSync(await download.path()),
      })
      await reopened.assertVisible(reopened.getByText('Opened Morning light', { exact: true }))
      await reopened.getByRole('button', { name: 'Review', exact: true }).click()
      await reopened.assertNotChecked(
        reopened.getByRole('switch', { name: 'Cut and fold guides', exact: true })
      )
      const [second] = await Promise.all([
        reopened.waitForEvent('download'),
        reopened.getByRole('button', { name: 'Save editable .fanzine', exact: true }).click(),
      ])
      const archive = inspectFanzineArchive(await second.path())
      assert.equal(archive.manifest.title, 'Morning light')
      assert.include(JSON.stringify(archive.document.pages), 'Written just before download')
      assert.deepEqual(archive.document.pages[7].style, {
        backgroundColor: '#1d3f36',
        texture: 'paper-grain',
      })
      assert.include(
        archive.assetPaths,
        `assets/${createHash('sha256').update(readFileSync(photo)).digest('hex')}.png`
      )
      assert.isAbove(archive.assetPaths.length, 1)
      assert.isTrue(archive.allHashesValid)
    })

  test('requires a new file after an edit during export on {device}')
    .with([
      { device: 'desktop', width: 1440 },
      { device: 'phone', width: 390 },
    ])
    .run(async ({ browserContext, visit, route, assert }, { width }) => {
      await browserContext.route('**/sw.js*', (request) => request.abort())
      const page = await visit(
        route('localized.editor', { locale: 'en' }, { qs: { template: 'photo-zine' } })
      )
      const title = page.getByLabel('Fanzine title', { exact: true })
      await title.fill('First edition')
      await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
      await page.setViewportSize({ width, height: 844 })
      const cover = '**/images/templates/photo-sunlit.webp'
      const release = Promise.withResolvers<void>()
      await page.route(
        cover,
        async (request) => {
          await release.promise
          await request.continue()
        },
        { times: 1 }
      )
      const first = page.waitForEvent('download')
      try {
        await Promise.all([page.waitForRequest(cover), downloadByShortcut(page)])
        if (width === 390) {
          await page.getByTestId('editor-file-menu').click()
          await page
            .getByRole('menuitem', { name: 'Rename fanzine First edition', exact: true })
            .click()
        }
        await title.fill('Latest edition')
        if (width === 390)
          await page.getByRole('button', { name: 'Save name', exact: true }).click()
      } finally {
        release.resolve()
      }
      const original = await first
      assert.equal(original.suggestedFilename(), 'first-edition.fanzine')
      await page.getByRole('link', { name: 'Fanzines home', exact: true }).click()
      const dialog = page.getByRole('dialog', { name: 'Leave the editor?', exact: true })
      await page.assertTextContains(dialog, 'The file doesn’t include your latest changes.')
      await page.assertNotExists(
        dialog.getByRole('button', { name: 'I have the file', exact: true })
      )
      const [latest] = await Promise.all([
        page.waitForEvent('download'),
        dialog.getByRole('button', { name: 'Download .fanzine backup', exact: true }).click(),
      ])
      assert.equal(inspectFanzineArchive(await latest.path()).manifest.title, 'Latest edition')
      await dialog.getByRole('button', { name: 'I have the file', exact: true }).click()
      await page.assertPath(route('localized.home', { locale: 'en' }))
    })

  test('can stay after the browser cancels an editable download on {device}')
    .with([
      { device: 'desktop', width: 1440 },
      { device: 'phone', width: 390 },
    ])
    .run(async ({ browser, cleanup, route, assert }, { width }) => {
      const context = await browser.newContext({
        baseURL: `http://${process.env.HOST}:${process.env.PORT}`,
        viewport: { width, height: 844 },
        acceptDownloads: false,
      })
      cleanup(() => context.close())
      const page = await context.visit(route('localized.editor', { locale: 'en' }))
      await page
        .getByRole('button', { name: width === 390 ? '+ Text' : 'Text', exact: true })
        .click()
      const text = page.getByLabel('Edit the zine text', { exact: true })
      await text.fill('Unconfirmed edition')
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        downloadByShortcut(page),
      ])
      assert.isNotNull(await download.failure())
      await page.assertVisible(
        page.getByText('Download started · Check your files', { exact: true })
      )
      await page.getByRole('link', { name: 'Fanzines home', exact: true }).click()
      const dialog = page.getByRole('dialog', { name: 'Leave the editor?', exact: true })
      await page.assertVisible(dialog.getByRole('button', { name: 'I have the file', exact: true }))
      await page.assertVisible(dialog.getByRole('button', { name: 'Discard changes', exact: true }))
      await dialog.getByRole('button', { name: 'Stay', exact: true }).click()
      await page.assertPath(route('localized.editor', { locale: 'en' }))
      await page.assertNotExists(dialog)
      await page.assertVisible(page.getByTestId('active-page'))
      await page.getByRole('link', { name: 'Fanzines home', exact: true }).click()
      await dialog.getByRole('button', { name: 'Discard changes', exact: true }).click()
      await page.assertPath(route('localized.home', { locale: 'en' }))
    })

  test('keeps the photo zine open when an original is {problem}')
    .with([
      { problem: 'missing', status: 404, size: 0 },
      { problem: 'missing on a phone', status: 404, size: 0, phone: true },
      { problem: 'undecodable', status: 200, size: 24 },
      { problem: 'over 30 MiB', status: 200, size: 30 * 1024 * 1024 + 1 },
    ])
    .run(async ({ browserContext, visit, route, assert }, { size, status, phone }) => {
      await browserContext.route('**/sw.js*', (request) => request.abort())
      const page = await visit(
        route('localized.editor', { locale: 'en' }, { qs: { template: 'photo-zine' } })
      )
      await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
      if (phone) await page.setViewportSize({ width: 390, height: 844 })
      const body = Buffer.alloc(size)
      readFileSync(app.makePath('tests/fixtures/blue-600x300.png')).copy(body)
      await page.route('**/images/templates/photo-sunlit.webp', (request) =>
        request.fulfill({ status, body, contentType: 'image/png' })
      )
      const downloads: string[] = []
      page.on('download', (file) => downloads.push(file.suggestedFilename()))
      await downloadByShortcut(page)
      const reason =
        size > 30 * 1024 * 1024
          ? 'Each image can be up to 30 MiB. The .fanzine file can be up to 100 MiB.'
          : 'An original image is missing or unreadable. Reconnect or replace the image and try again.'
      await page.assertVisible(page.getByText(reason, { exact: true }))
      await page.assertVisible(page.getByTestId('active-page'))
      assert.isEmpty(downloads)
    })

  test('keeps unopenable text on the canvas instead of downloading a broken file', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    const text = page.getByLabel('Edit the zine text', { exact: true })
    await text.fill('Line\n'.repeat(300))
    const downloads: string[] = []
    page.on('download', (file) => downloads.push(file.suggestedFilename()))
    await downloadByShortcut(page)
    await page.assertVisible(
      page.getByText(
        'This copy couldn’t reopen. Check the text and page content, then try again.',
        { exact: true }
      )
    )
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    assert.isEmpty(downloads)
  })

  test('exports the original photo after the selected file disappears', async ({
    visit,
    route,
    assert,
    cleanup,
  }) => {
    const dir = mkdtempSync(join(tmpdir(), 'fanzine-photo-'))
    cleanup(() => rmSync(dir, { recursive: true, force: true }))
    const file = join(dir, 'photo.png')
    const bytes = readFileSync(app.makePath('tests/fixtures/blue-600x300.png'))
    writeFileSync(file, bytes)
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: 'Choose photos', exact: true }).click(),
    ])
    await chooser.setFiles(file)
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    rmSync(file)

    const download = await saveFile(page, 10000)
    const archive = inspectFanzineArchive(await download.path())
    assert.isTrue(archive.allHashesValid)
    assert.deepEqual(archive.assetPaths, [
      `assets/${createHash('sha256').update(bytes).digest('hex')}.png`,
    ])
  })

  test('keeps the photo in an in-flight export when the user undoes its insertion and edits again', async ({
    browserContext,
    visit,
    route,
    assert,
  }) => {
    await browserContext.route('**/sw.js*', (request) => request.abort())
    const page = await visit(`${route('localized.editor', { locale: 'en' })}?template=photo-zine`)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.assertVisible(page.getByText('8 of 8 pages', { exact: true }))
    await page.getByTestId('page-tile-p1').click()
    const photo = app.makePath('tests/fixtures/blue-600x300.png')
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: 'Image', exact: true }).click(),
    ])
    await chooser.setFiles(photo)
    await page.assertVisible(page.getByText('blue-600x300.png', { exact: true }))
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')

    const cover = '**/images/templates/photo-sunlit.webp'
    const resume = Promise.withResolvers<void>()
    await page.route(
      cover,
      async (request) => {
        await resume.promise
        await request.continue()
      },
      { times: 1 }
    )
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await Promise.all([
      page.waitForRequest(cover, { timeout: 10000 }),
      page.getByRole('menuitem', { name: 'Download .fanzine', exact: true }).click(),
    ])
    let downloaded
    try {
      await page.keyboard.press('Control+z')
      await page.assertNotDisabled(page.getByRole('button', { name: 'Redo', exact: true }))
      await page.getByRole('button', { name: 'Shape', exact: true }).click()
      await page.getByRole('menuitem', { name: 'Circle', exact: true }).click()
      await page.assertDisabled(page.getByRole('button', { name: 'Redo', exact: true }))
      downloaded = page.waitForEvent('download', { timeout: 15000 })
    } finally {
      resume.resolve()
    }
    const download = await downloaded
    const archive = inspectFanzineArchive(await download.path())
    const hash = createHash('sha256').update(readFileSync(photo)).digest('hex')
    assert.include(archive.assetPaths, `assets/${hash}.png`)
    assert.isTrue(archive.allHashesValid)
  })

  test('exports a self-contained .fanzine archive with bundled starter assets, uploaded images, and cover preview', async ({
    visit,
    route,
    assert,
    cleanup,
  }) => {
    const tempDir = mkdtempSync(join(tmpdir(), 'fanzine-export-'))
    cleanup(() => rmSync(tempDir, { recursive: true, force: true }))

    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByRole('button', { name: 'Templates', exact: true }).click()
    await page.getByRole('button', { name: 'Start with Photo zine', exact: true }).click()
    await page.assertVisible(page.getByText('8 of 8 pages', { exact: true }))

    await page
      .getByTestId('image-file-input')
      .setInputFiles(app.makePath('tests/fixtures/blue-600x300.png'))

    const download = await saveFile(page)

    assert.equal(download.suggestedFilename(), 'fanzine.fanzine')
    const savedPath = join(tempDir, download.suggestedFilename())
    await download.saveAs(savedPath)

    const inspected = inspectFanzineArchive(savedPath)

    assert.isTrue(inspected.allCrcsValid)
    assert.isTrue(inspected.allHashesValid)
    assert.equal(inspected.manifest.containerVersion, 1)
    assert.equal(inspected.manifest.schemaVersion, 1)
    assert.equal(inspected.document.format, 'mini-8')
    assert.equal(inspected.document.paperSize, 'a4')
    assert.equal(inspected.document.pages.length, 8)
    assert.isAtLeast(inspected.assetPaths.length, 2)
    assert.isNotNull(inspected.previewPath)
  })

  test('reopens a saved .fanzine archive into an empty editor with original text and image intact', async ({
    visit,
    route,
    assert,
    cleanup,
  }) => {
    const tempDir = mkdtempSync(join(tmpdir(), 'fanzine-roundtrip-'))
    cleanup(() => rmSync(tempDir, { recursive: true, force: true }))

    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    // Author distinctive text on the front cover.
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    const textInput = page.getByLabel('Edit the zine text', { exact: true })
    await page.assertVisible(textInput)
    await textInput.fill('Midnight Risograph #42')
    await textInput.press('Control+Enter')
    await page.assertNotVisible(textInput)

    // Author a centered image-filled rectangle with Risograph blue filter on page 1.
    await page.getByTestId('page-tile-p1').click()
    await page.getByRole('button', { name: 'Shape', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Rectangle', exact: true }).click()

    const fillChooserPromise = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Fill with image', exact: true }).click()
    const fillChooser = await fillChooserPromise
    await fillChooser.setFiles(app.makePath('tests/fixtures/blue-600x300.png'))
    await page.assertVisible(page.getByText('blue-600x300.png', { exact: true }))

    await page
      .getByRole('radiogroup', { name: 'Image filter', exact: true })
      .getByRole('radio', { name: 'Risograph', exact: true })
      .click({ force: true })
    await page
      .getByRole('radiogroup', { name: 'Risograph ink color', exact: true })
      .getByRole('radio', { name: 'Riso blue', exact: true })
      .click({ force: true })

    // Export .fanzine and reset the editor to an empty state.
    const download = await saveFile(page)
    const savedPath = join(tempDir, download.suggestedFilename())
    await download.saveAs(savedPath)

    await discardLocalDraft(page)
    await page.assertVisible(page.getByText('0 of 8 pages', { exact: true }))
    await page.assertVisible(page.getByRole('button', { name: 'Open .fanzine', exact: true }))

    // Re-import the archive into the empty editor and assert surviving text and image fill.
    await page.getByTestId('fanzine-file-input').setInputFiles(savedPath)
    await page.assertVisible(page.getByText('Opened fanzine.fanzine', { exact: true }))
    await page.assertVisible(page.getByText('2 of 8 pages', { exact: true }))

    await page.getByTestId('active-page').dblclick({ position: { x: 180, y: 125 } })
    const restoredText = page.getByLabel('Edit the zine text', { exact: true })
    await page.assertVisible(restoredText)
    assert.equal(await restoredText.inputValue(), 'Midnight Risograph #42')
    await restoredText.press('Escape')
    await page.assertNotVisible(restoredText)

    await page.getByTestId('page-tile-p1').click()
    await page.getByTestId('active-page').click()
    await page.assertVisible(
      page.getByTestId('inspector-breadcrumb').getByText('Rectangle', { exact: true })
    )
    await page.assertVisible(page.getByText('blue-600x300.png', { exact: true }))
    assert.isTrue(
      await page
        .getByRole('radiogroup', { name: 'Image filter', exact: true })
        .getByRole('radio', { name: 'Risograph', exact: true })
        .isChecked()
    )
    assert.isTrue(
      await page
        .getByRole('radiogroup', { name: 'Risograph ink color', exact: true })
        .getByRole('radio', { name: 'Riso blue', exact: true })
        .isChecked()
    )
  })

  test('downloads a printable A4 PDF after importing a .fanzine archive', async ({
    visit,
    route,
    assert,
    cleanup,
  }) => {
    const tempDir = mkdtempSync(join(tmpdir(), 'fanzine-pdf-'))
    cleanup(() => rmSync(tempDir, { recursive: true, force: true }))

    const fixturePath = join(tempDir, 'printable.fanzine')
    writeFileSync(
      fixturePath,
      Buffer.from(
        createMinimalFanzineArchiveBytes({ title: 'Printable Zine', coverText: 'Print Me' })
      )
    )

    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByTestId('fanzine-file-input').setInputFiles(fixturePath)
    await page.assertVisible(page.getByText('Opened Printable Zine', { exact: true }))

    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page.assertVisible(
      page.getByRole('button', { name: 'Save editable .fanzine', exact: true })
    )

    const pdfPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download A4 PDF', exact: true }).click()
    const pdfDownload = await pdfPromise

    assert.equal(pdfDownload.suggestedFilename(), 'fanzine-a4.pdf')
    const pdfPath = join(tempDir, 'fanzine-a4.pdf')
    await pdfDownload.saveAs(pdfPath)
    const pdf = inspectPdf(pdfPath)
    assert.equal(pdf.pageCount, 1)
    assert.equal(pdf.pages[0].orientation, 'landscape')
  })

  test('keeps the current draft when canceling Open', async ({ visit, route, assert, cleanup }) => {
    const tempDir = mkdtempSync(join(tmpdir(), 'fanzine-cancel-'))
    cleanup(() => rmSync(tempDir, { recursive: true, force: true }))

    const previewBytes = new Uint8Array(
      readFileSync(app.makePath('tests/fixtures/blue-600x300.png'))
    )
    const incomingPath = join(tempDir, 'incoming.fanzine')
    writeFileSync(
      incomingPath,
      Buffer.from(
        createMinimalFanzineArchiveBytes({
          title: 'Incoming Zine',
          coverText: 'Incoming Cover',
          previewPngBytes: previewBytes,
        })
      )
    )

    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByRole('button', { name: 'Text', exact: true }).click()
    const textInput = page.getByLabel('Edit the zine text', { exact: true })
    await textInput.fill('Original Draft')
    await textInput.press('Control+Enter')
    await page.assertNotVisible(textInput)

    await page.getByTestId('fanzine-file-input').setInputFiles(incomingPath)
    const confirmDialog = page.getByRole('dialog', {
      name: 'Open Incoming Zine in this tab?',
      exact: true,
    })
    await page.assertVisible(confirmDialog)
    await page.assertVisible(confirmDialog.getByTestId('confirm-cover-preview'))

    await confirmDialog.getByRole('button', { name: 'Keep my zine', exact: true }).click()
    await page.assertNotVisible(confirmDialog)

    await page.getByTestId('active-page').dblclick({ position: { x: 180, y: 125 } })
    const keptText = page.getByLabel('Edit the zine text', { exact: true })
    await page.assertVisible(keptText)
    assert.equal(await keptText.inputValue(), 'Original Draft')
  })

  test('keeps Undo inside the newly opened file', async ({ visit, route }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const shape = page.getByRole('button', { name: 'Shape', exact: true })
    await shape.click()
    await page.getByRole('menuitem', { name: 'Rectangle', exact: true }).click()
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await page.getByTestId('fanzine-file-input').setInputFiles({
      name: 'incoming.fanzine',
      mimeType: 'application/zip',
      buffer: Buffer.from(
        createMinimalFanzineArchiveBytes({ title: 'Temporary Zine', coverText: 'Temporary Cover' })
      ),
    })
    await page.getByRole('button', { name: 'Discard changes and open', exact: true }).click()
    await page.assertVisible(page.getByText('Opened Temporary Zine', { exact: true }))
    const undo = page.getByRole('button', { name: 'Undo', exact: true })
    await page.assertDisabled(undo)
    await shape.click()
    await page.getByRole('menuitem', { name: 'Circle', exact: true }).click()
    await undo.click()
    await page.assertDisabled(undo)
    await page.getByTestId('active-page').dblclick({ position: { x: 180, y: 125 } })
    await page.assertInputValue(
      page.getByLabel('Edit the zine text', { exact: true }),
      'Temporary Cover'
    )
  })

  test('downloading edits to an opened file leaves the original bytes intact', async ({
    visit,
    route,
    assert,
    cleanup,
  }) => {
    const tempDir = mkdtempSync(join(tmpdir(), 'fanzine-source-'))
    cleanup(() => rmSync(tempDir, { recursive: true, force: true }))
    const incoming = join(tempDir, 'incoming.fanzine')
    const bytes = Buffer.from(
      createMinimalFanzineArchiveBytes({ title: 'First edition', coverText: 'Original' })
    )
    writeFileSync(incoming, bytes)
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByTestId('fanzine-file-input').setInputFiles(incoming)
    const title = page.getByLabel('Fanzine title', { exact: true })
    await page.assertInputValue(title, 'First edition')
    await title.fill('Edited')
    const [download] = await Promise.all([page.waitForEvent('download'), downloadByShortcut(page)])
    assert.equal(inspectFanzineArchive(await download.path()).manifest.title, 'Edited')
    assert.deepEqual(readFileSync(incoming), bytes)
  })

  test('rejects a corrupt .fanzine file without losing the active draft', async ({
    visit,
    route,
    cleanup,
  }) => {
    const tempDir = mkdtempSync(join(tmpdir(), 'fanzine-corrupt-'))
    cleanup(() => rmSync(tempDir, { recursive: true, force: true }))

    const corruptPath = join(tempDir, 'broken.fanzine')
    writeFileSync(corruptPath, 'this is definitely not a zip archive')

    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page
      .getByTestId('image-file-input')
      .setInputFiles(app.makePath('tests/fixtures/blue-600x300.png'))
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))

    await page.getByTestId('fanzine-file-input').setInputFiles(corruptPath)
    await page.assertVisible(page.getByText('Could not open .fanzine', { exact: true }))
    await page.assertVisible(
      page.getByText('This file is not a valid or intact .fanzine archive.', { exact: true })
    )
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
  })

  test('rasterizes SVG images to PNG when exporting a .fanzine archive', async ({
    visit,
    route,
    assert,
    cleanup,
  }) => {
    const tempDir = mkdtempSync(join(tmpdir(), 'fanzine-svg-'))
    cleanup(() => rmSync(tempDir, { recursive: true, force: true }))

    const svgPath = join(tempDir, 'badge.svg')
    writeFileSync(
      svgPath,
      '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="#e8612f"/></svg>'
    )

    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByTestId('image-file-input').setInputFiles(svgPath)
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))

    const download = await saveFile(page)
    const archivePath = join(tempDir, 'with-svg.fanzine')
    await download.saveAs(archivePath)

    const inspected = inspectFanzineArchive(archivePath)
    assert.isTrue(inspected.allCrcsValid)
    assert.isTrue(inspected.allHashesValid)
    assert.lengthOf(inspected.assetPaths, 1)
    assert.isTrue(inspected.assetPaths[0].endsWith('.png'))
  })

  test('rejects a zero-dimension SVG image with a skipped-file toast without breaking export', async ({
    visit,
    route,
    assert,
    cleanup,
  }) => {
    const tempDir = mkdtempSync(join(tmpdir(), 'fanzine-zero-svg-'))
    cleanup(() => rmSync(tempDir, { recursive: true, force: true }))

    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByTestId('image-file-input').setInputFiles([
      {
        name: 'empty.svg',
        mimeType: 'image/svg+xml',
        buffer: Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0"><circle cx="10" cy="10" r="5"/></svg>'
        ),
      },
      {
        name: 'badge.svg',
        mimeType: 'image/svg+xml',
        buffer: Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="#e8612f"/></svg>'
        ),
      },
    ])

    await page.assertVisible(page.getByText('Image not loaded', { exact: true }))
    await page.assertVisible(page.getByText('1 file was skipped: empty.svg.', { exact: true }))
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))

    const download = await saveFile(page)
    const archivePath = join(tempDir, 'after-zero-svg.fanzine')
    await download.saveAs(archivePath)

    const inspected = inspectFanzineArchive(archivePath)
    assert.isTrue(inspected.allCrcsValid)
    assert.isTrue(inspected.allHashesValid)
    assert.lengthOf(inspected.assetPaths, 1)
  })

  test('rejects a zero-dimension SVG shape fill with a skipped-file toast', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByRole('button', { name: 'Shape', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Circle', exact: true }).click()
    const [picker] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: 'Fill with image', exact: true }).click(),
    ])
    await picker.setFiles({
      name: 'zero-fill.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0"><circle cx="10" cy="10" r="5"/></svg>'
      ),
    })

    await page.assertVisible(page.getByText('Image not loaded', { exact: true }))
    await page.assertVisible(page.getByText('1 file was skipped: zero-fill.svg.', { exact: true }))
    await page.assertVisible(page.getByRole('button', { name: 'Fill with image', exact: true }))
  })

  test('resets the imported document title when switching to a starter template', async ({
    visit,
    route,
    assert,
    cleanup,
  }) => {
    const tempDir = mkdtempSync(join(tmpdir(), 'fanzine-reset-title-'))
    cleanup(() => rmSync(tempDir, { recursive: true, force: true }))

    const titledPath = join(tempDir, 'summer-issue.fanzine')
    writeFileSync(
      titledPath,
      Buffer.from(
        createMinimalFanzineArchiveBytes({ title: 'Summer Issue', coverText: 'Summer Issue' })
      )
    )

    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByTestId('fanzine-file-input').setInputFiles(titledPath)
    await page.assertVisible(page.getByText('Opened Summer Issue', { exact: true }))

    await page.getByRole('button', { name: 'Templates', exact: true }).click()
    await page.getByRole('button', { name: 'Start with Pocket planner', exact: true }).click()
    const templateDialog = page.getByRole('dialog', {
      name: 'Start a new fanzine with Pocket planner?',
      exact: true,
    })
    await page.assertVisible(templateDialog)
    await templateDialog
      .getByRole('button', { name: 'Discard changes and start', exact: true })
      .click()
    await page.assertNotVisible(templateDialog)

    const download = await saveFile(page)
    assert.equal(download.suggestedFilename(), 'fanzine.fanzine')
  })
})
