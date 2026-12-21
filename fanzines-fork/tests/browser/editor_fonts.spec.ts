import { readFileSync } from 'node:fs'
import { readZipArchive } from '../../inertia/utils/zip.js'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import limiter from '@adonisjs/limiter/services/main'
import { useFakeDisk } from '#tests/helpers/drive'
import app from '@adonisjs/core/services/app'
import {
  downloadCoverWithFont,
  downloadCoverWithLegacyFont,
  libraryWithDamagedChecksum,
  openLegacyFontLibrary,
  reopenDownloadedCover,
  failCoverFont,
  openAddFont,
  startCoverFont,
  exceedTextHeight,
  exceedDocumentSize,
  exceedArchiveSize,
  openOrbitWithFullLibrary,
  fontPickerViews,
  undoFontChange,
  switchToBundledRegular,
  pickFamilyByKeyboard,
  pagedFontLibrary,
  pickWhileLoadingOlderFaces,
  alternateFaces,
  downloadAlternateFace,
  switchStyleWhileTyping,
  changeTextBoxWhileLoading,
  exceedLimitWhileTyping,
  black,
  namedFont,
  bold,
  italic,
  fontLibrary,
  openCoverLibrary,
  regular,
  otherFamily,
} from '#tests/helpers/my_fonts'
import { saveFile, saveToCloud, recordProjectWrites } from '#tests/helpers/save_menu'
import { inspectFanzineArchive } from '#tests/helpers/fanzine_inspect'
import { sha256Hex } from '../../inertia/utils/sha256.js'

test.group('Editor fonts', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => () => limiter.clear(['memory']))

  test('an editable download works without newer promise and abort helpers', async (ctx) => {
    await ctx.browserContext.addInitScript(`
      delete Promise.withResolvers
      delete AbortSignal.any
      delete AbortSignal.timeout
    `)
    const page = await ctx.visit(ctx.route('localized.editor', { locale: 'en' }))
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    await page.getByLabel('Edit the zine text', { exact: true }).fill('My backup')
    const download = await saveFile(page, 5000)
    const { document } = inspectFanzineArchive(await download.path())
    ctx.assert.include(document.pages[0].elements[0], { text: 'My backup' })
  })

  test('the editable copy embeds the exact chosen font bytes', async (ctx) => {
    const path = await downloadCoverWithFont(ctx)
    const entries = await readZipArchive(readFileSync(path))
    ctx.assert.deepEqual(
      entries.filter((entry) => entry.name.startsWith('fonts/')).map((entry) => entry.data),
      [new Uint8Array(regular)]
    )
  })

  test('the editable copy links the cover text to the embedded face', async (ctx) => {
    const path = await downloadCoverWithFont(ctx)
    const { document } = inspectFanzineArchive(path)
    const id = await sha256Hex(new Uint8Array(regular))
    ctx.assert.include(document.pages[0].elements[0], {
      fontFamily: 'fz-' + id,
      fontStyle: 'normal',
    })
  })

  test('the editable copy carries the chosen face’s notices in its font record', async (ctx) => {
    const path = await downloadCoverWithFont(ctx)
    const { document } = inspectFanzineArchive(path)
    const id = await sha256Hex(new Uint8Array(regular))
    ctx.assert.deepPropertyVal(document, 'fonts', {
      [id]: {
        family: 'Source Code Pro',
        style: 'Regular',
        weight: 400,
        path: 'fonts/' + id + '.ttf',
        bytes: regular.length,
        notices: ['SIL Open Font License'],
      },
    })
  })

  test('switching a bold text box to a custom family keeps Bold', async (ctx) => {
    const { style } = await pickFamilyByKeyboard(ctx)
    ctx.assert.equal(await style.locator('option:checked').innerText(), 'Bold')
  })

  test('the style picker lists all supplied faces in weight order', async (ctx) => {
    const { style } = await pickFamilyByKeyboard(ctx)
    ctx.assert.deepEqual(await style.getByRole('option').allTextContents(), [
      'Regular',
      'Italic',
      'Bold',
      'Bold Italic',
      'Black',
    ])
  })

  test('the style picker omits Bold and other unavailable faces', async (ctx) => {
    const { style } = await pickFamilyByKeyboard(ctx, [regular, italic])
    ctx.assert.deepEqual(await style.getByRole('option').allTextContents(), ['Regular', 'Italic'])
  })

  test('an exact face is usable while the remaining styles are still loading', async (ctx) => {
    const { page } = await pickWhileLoadingOlderFaces(ctx, regular, bold)
    await page.getByRole('button', { name: 'Font: Source Code Pro Bold', exact: true }).waitFor()
  })

  test('a family change preserves Bold when the matching face arrives on a later style page', async (ctx) => {
    const { page, release } = await pickWhileLoadingOlderFaces(ctx, bold, regular)
    await page.getByText('Working…', { exact: true }).waitFor()
    release.resolve()
    await page.getByRole('button', { name: 'Font: Source Code Pro Bold', exact: true }).waitFor()
  })

  test('a failed page during a family change keeps the original font', async (ctx) => {
    const { page, release } = await pickWhileLoadingOlderFaces(ctx, bold, regular)
    release.resolve('fail')
    await page.getByRole('button', { name: 'Retry', exact: true }).waitFor()
    await page.assertVisible(page.getByRole('button', { name: 'Font: Outfit', exact: true }))
  })

  test('Retry finds Bold on the failed page before applying the family', async (ctx) => {
    const { page, release } = await pickWhileLoadingOlderFaces(ctx, bold, regular)
    release.resolve('fail')
    await page.getByRole('button', { name: 'Retry', exact: true }).click()
    await page.getByRole('button', { name: 'Font: Source Code Pro Bold', exact: true }).waitFor()
  })

  test('reopening a paged font picker shows a family added in another tab', async (ctx) => {
    const owner = await pagedFontLibrary()
    const upload = await openCoverLibrary(ctx, owner.user)
    const page = await ctx.visit(ctx.route('localized.editor', { locale: 'en' }))
    page.setDefaultTimeout(5000)
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    const trigger = page.getByRole('button', { name: 'Font: Outfit', exact: true })
    await trigger.click()
    await page.getByRole('button', { name: 'Show more fonts', exact: true }).waitFor()
    await page.keyboard.press('Escape')

    await upload.choose(otherFamily)
    await upload.confirm()
    await upload.dialog.getByText('Font added.', { exact: true }).waitFor({ timeout: 5000 })

    await trigger.click()
    const library = page.getByRole('group', { name: 'My fonts', exact: true })
    // Bangers sorts before the previous first page of families.
    await page.assertText(library.getByRole('option').first(), 'Bangers')
  })

  test('reopening the picker lets you use loaded fonts when the list is unavailable', async (ctx) => {
    useFakeDisk()
    const owner = await fontLibrary()
    await owner.add(regular)
    await ctx.browserContext.route('**/sw.js*', (request) => request.abort())
    const { page } = await openCoverLibrary(ctx, owner.user)
    await page.keyboard.press('Escape')
    const trigger = page.getByRole('button', { name: 'Font: Outfit', exact: true })
    const face = page.getByRole('option', { name: 'Source Code Pro', exact: true })
    await trigger.click()
    await face.waitFor({ timeout: 5000 })
    await page.keyboard.press('Escape')
    await face.waitFor({ state: 'hidden' })
    await page.route(`**${ctx.route('my_fonts.index')}?*families=true*`, (request) =>
      request.abort()
    )
    await trigger.click()
    await page.getByRole('button', { name: 'Retry', exact: true }).waitFor({ timeout: 5000 })
    await face.click({ timeout: 5000 })
    await page.assertVisible(
      page.getByRole('button', { name: 'Font: Source Code Pro Regular', exact: true })
    )
  })

  test('Show more fonts makes the next family selectable by keyboard', async (ctx) => {
    const owner = await pagedFontLibrary()
    const { page } = await openCoverLibrary(ctx, owner.user)
    page.setDefaultTimeout(5000)
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Font: Outfit', exact: true }).press('ArrowDown')
    const more = page.getByRole('button', { name: 'Show more fonts', exact: true })
    await more.waitFor()
    await page.keyboard.press('Tab')
    await more.and(page.locator(':focus')).press('Enter')
    const option = page.getByRole('option', { name: 'Source Code Pro', exact: true })
    await option.and(page.locator(':focus')).press('Enter')
    await page.assertVisible(
      page.getByRole('button', { name: 'Font: Source Code Pro Bold', exact: true })
    )
  })

  test('a family can fall back to Regular when another directory page is unavailable', async (ctx) => {
    const owner = await pagedFontLibrary()
    await ctx.browserContext.route('**/sw.js*', (request) => request.abort())
    const { page } = await openCoverLibrary(ctx, owner.user)
    await page.keyboard.press('Escape')
    await page.route(`**${ctx.route('my_fonts.index')}?*families=true*page=2`, (request) =>
      request.abort()
    )
    await page.getByRole('button', { name: 'Font: Outfit', exact: true }).click()
    await page.getByRole('button', { name: 'Show more fonts', exact: true }).click()
    await page.getByRole('button', { name: 'Retry', exact: true }).waitFor()
    await page.getByRole('option', { name: 'Family 0', exact: true }).click()
    await page.assertVisible(
      page.getByRole('button', { name: 'Font: Family 0 Regular', exact: true })
    )
  })

  test('a bundled face finds its other styles beyond the first directory page', async (ctx) => {
    const owner = await pagedFontLibrary()
    await owner.add(namedFont('Space Mono', 'Light'))
    await ctx.browserContext.initiateSession({ domain: process.env.HOST })
    await ctx.browserContext.loginAs(owner.user)
    const page = await ctx.visit(ctx.route('localized.editor', { locale: 'en' }))
    page.setDefaultTimeout(5000)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page
      .getByTestId('fanzine-file-input')
      .setInputFiles(app.makePath('tests/fixtures/orbit.fanzine'))
    await page.getByText('Opened Orbit', { exact: true }).waitFor()
    await page.getByTestId('active-page').dblclick({ position: { x: 180, y: 125 } })
    await page
      .getByRole('combobox', { name: 'Style', exact: true })
      .selectOption({ label: 'Light' })
    await page.assertVisible(
      page.getByRole('button', { name: 'Font: Space Mono Light', exact: true })
    )
  })

  test('a newly uploaded style is available after the picker has already been opened', async (ctx) => {
    useFakeDisk()
    const owner = await fontLibrary()
    await owner.add(regular)
    const { page, dialog, picker, choose, confirm } = await openCoverLibrary(ctx, owner.user)
    page.setDefaultTimeout(5000)
    await page.keyboard.press('Escape')
    const trigger = page.getByRole('button', { name: 'Font: Outfit', exact: true })
    const family = page.getByRole('option', { name: 'Source Code Pro', exact: true })
    await trigger.click()
    await family.waitFor()
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Add font', exact: true }).click()
    await page.assertNotDisabled(picker)
    await choose(bold)
    await confirm()
    await dialog.getByText('Font added.', { exact: true }).waitFor()
    await page.keyboard.press('Escape')
    await trigger.click()
    await family.click()
    await page.getByRole('button', { name: 'Font: Source Code Pro Bold', exact: true }).waitFor()
  })

  test('the selected family gains its new style even when another upload fails', async (ctx) => {
    const { page, style } = await pickFamilyByKeyboard(ctx, [regular])
    page.setDefaultTimeout(5000)
    await page.getByRole('button', { name: 'Add font', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'My fonts', exact: true })
    const picker = dialog.getByLabel('Choose fonts', { exact: true })
    await page.assertNotDisabled(picker)
    await picker.setInputFiles([
      app.makePath('tests/fixtures/fonts/SourceCodePro-Bold.ttf'),
      app.makePath('tests/fixtures/fonts/Bangers-Regular.ttf'),
    ])
    await dialog.getByRole('checkbox').nth(0).check()
    await dialog.getByRole('checkbox').nth(1).check()
    await dialog.getByRole('button', { name: 'Add to My fonts', exact: true }).click()
    await dialog.getByText('Added 1 · Skipped 0 · Failed 1', { exact: true }).waitFor()
    await page.keyboard.press('Escape')
    await style.selectOption({ label: 'Bold' })
    await page.assertVisible(
      page.getByRole('button', { name: 'Font: Source Code Pro Bold', exact: true })
    )
  })

  test('the editable copy embeds the exact bytes for {label}')
    .with(alternateFaces)
    .run(async (ctx, { label, bytes, format }) => {
      const path = await downloadAlternateFace(ctx, label)
      const id = await sha256Hex(new Uint8Array(bytes))
      const entries = await readZipArchive(readFileSync(path))
      const font = entries.find((entry) => entry.name === `fonts/${id}.${format}`)
      ctx.assert.deepEqual(font?.data, new Uint8Array(bytes))
    })

  test('the cover text references {label} without synthetic styling')
    .with(alternateFaces)
    .run(async (ctx, { label, bytes }) => {
      const path = await downloadAlternateFace(ctx, label)
      const { document } = inspectFanzineArchive(path)
      const id = await sha256Hex(new Uint8Array(bytes))
      ctx.assert.include(document.pages[0].elements[0], {
        fontFamily: 'fz-' + id,
        fontStyle: 'normal',
      })
    })

  test('a failed face leaves the previous lettering in place', async (ctx) => {
    const { page, trigger } = await failCoverFont(ctx)
    await page.assertVisible(trigger)
  })

  test('a download after a failed selection keeps the original font on the text', async (ctx) => {
    const { page } = await failCoverFont(ctx)
    const download = await saveFile(page)
    const { document } = inspectFanzineArchive(await download.path())
    ctx.assert.include(document.pages[0].elements[0], { fontFamily: 'Outfit', fontStyle: 'bold' })
  })

  test('Retry applies the selected face after a failed download', async (ctx) => {
    const { page } = await failCoverFont(ctx)
    await page.getByRole('button', { name: 'Retry', exact: true }).click()
    await page.assertVisible(
      page.getByRole('button', { name: 'Font: Source Code Pro Bold', exact: true })
    )
  })

  test('Tab leaves the listbox for the My fonts action', async (ctx) => {
    useFakeDisk()
    const { user } = await fontLibrary()
    const { page } = await openCoverLibrary(ctx, user)
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Font: Outfit', exact: true }).press('ArrowDown')
    await page
      .getByRole('option', { name: 'Outfit', exact: true })
      .and(page.locator(':focus'))
      .waitFor()
    const tab =
      process.platform === 'darwin' && ctx.browser.browserType().name() === 'webkit'
        ? 'Alt+Tab'
        : 'Tab'
    await page.keyboard.press(tab)
    const manage = page.getByRole('button', { name: 'My fonts', exact: true })
    await page.assertVisible(manage.and(page.locator(':focus')))
  })

  test('Add font focuses the file chooser', async (ctx) => {
    const { page, dialog } = await openAddFont(ctx)
    await page.assertVisible(
      dialog.getByLabel('Choose fonts', { exact: true }).and(page.locator(':focus'))
    )
  })

  test('closing the chooser restores focus to Add font', async (ctx) => {
    const { page, add } = await openAddFont(ctx)
    await page.keyboard.press('Escape')
    await page.assertVisible(add.and(page.locator(':focus')))
  })

  test('{locale} keeps the inline text editable after a style change on {device}')
    .with(fontPickerViews)
    .run(async (ctx, row) => {
      const { page, text, selected } = await switchStyleWhileTyping(ctx, row)
      await selected.waitFor()
      if (row.device !== 'desktop') {
        await page.keyboard.press('Escape')
        await page.getByRole('dialog').waitFor({ state: 'hidden' })
      }
      await text.waitFor()
      await text.press('End')
      await text.press('!')
      await page.assertInputValue(text, 'Año · Été · Edição!')
    })
    .tags(['@font-picker-views'])

  test('switching to a bundled style leaves a full Free library unchanged', async (ctx) => {
    const { owner, library } = await switchToBundledRegular(ctx)
    ctx.assert.deepEqual(await owner.fonts(), library)
  })

  test('going offline during the archive check keeps a bundled Space Mono selection', async (ctx) => {
    const { page } = await openOrbitWithFullLibrary(ctx)
    await page.getByRole('tab', { name: 'Layouts', exact: true }).click()
    await page.getByTestId('layout-category-visual').click()
    await page
      .getByRole('button', { name: 'Add Photo & caption to the front cover', exact: true })
      .click()
    await page
      .getByTestId('canvas-add-dock')
      .getByRole('button', { name: 'Text', exact: true })
      .click()
    await page.getByRole('button', { name: 'Font: Outfit', exact: true }).click()

    // Let the archive check finish with the local photo after the connection drops.
    const photo = '/images/templates/photo-street.webp'
    const release = Promise.withResolvers<void>()
    ctx.cleanup(() => release.resolve())
    await page.route(`**${photo}`, async (request) => {
      await release.promise
      await request.fulfill({ path: app.makePath('public' + photo) })
    })
    await Promise.all([
      page.waitForRequest(`**${photo}`),
      page
        .getByRole('group', { name: 'In this file', exact: true })
        .getByRole('option', { name: 'Space Mono', exact: true })
        .click(),
    ])
    await ctx.browserContext.setOffline(true)
    await page.getByText("You're offline", { exact: true }).waitFor()
    release.resolve()
    await page.assertVisible(
      page.getByRole('button', { name: 'Font: Space Mono Regular', exact: true })
    )
  })

  test('going offline cancels a library face that is still downloading', async (ctx) => {
    const { page, release, request } = await startCoverFont(ctx)
    await ctx.browserContext.setOffline(true)
    await page.getByText("You're offline", { exact: true }).waitFor()
    await page.getByText('Working…', { exact: true }).waitFor({ state: 'hidden' })
    release.resolve()
    const response = await request.response()
    await response?.finished()
    await page.assertVisible(page.getByRole('button', { name: 'Font: Outfit', exact: true }))
  })

  test('switching to Regular keeps the edited text linked to its bundled face', async (ctx) => {
    const { page, bundledId } = await switchToBundledRegular(ctx)
    const download = await saveFile(page)
    const path = await download.path()
    const { document } = inspectFanzineArchive(path)
    ctx.assert.include(document.pages[0].elements[0], {
      text: 'Été',
      fontFamily: 'fz-' + bundledId,
    })
  })

  test('a full Free library cannot replace the original bundled Regular bytes', async (ctx) => {
    const { page, bundledBytes } = await switchToBundledRegular(ctx)
    const download = await saveFile(page)
    const path = await download.path()
    const edited = await readZipArchive(readFileSync(path))
    ctx.assert.deepEqual(
      edited.filter((entry) => entry.name.startsWith('fonts/')).map((entry) => entry.data),
      [bundledBytes]
    )
  })

  test('undo restores the built-in face and its original text wrapping', async (ctx) => {
    const page = await undoFontChange(ctx)
    const undo = await saveFile(page)
    const before = inspectFanzineArchive(await undo.path())
    ctx.assert.include(before.document.pages[0].elements[0], { height: 180, fontFamily: 'Outfit' })
  })

  test('redo restores the library face and wraps with its monospace advances', async (ctx) => {
    const page = await undoFontChange(ctx)
    await page.getByRole('button', { name: 'Redo', exact: true }).click()
    const redo = await saveFile(page)
    const after = inspectFanzineArchive(await redo.path())
    // At 64 units only 18 monospace glyphs fit per line. The narrow i's need three lines.
    ctx.assert.include(after.document.pages[0].elements[0], {
      height: 232,
      fontFamily: 'fz-' + (await sha256Hex(new Uint8Array(bold))),
      text: 'i'.repeat(42),
    })
  })

  test('a new signed-in design autosaves the selected library font and reopens with it', async (ctx) => {
    useFakeDisk()
    const owner = await fontLibrary()
    await owner.add(regular)
    await ctx.browserContext.initiateSession({ domain: process.env.HOST })
    await ctx.browserContext.loginAs(owner.user)
    const page = await ctx.visit(ctx.route('localized.editor', { locale: 'en' }))
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    const text = page.getByLabel('Edit the zine text', { exact: true })
    await text.fill('A new headline')
    await page.getByRole('button', { name: 'Font: Outfit', exact: true }).click()
    await page.getByRole('option', { name: 'Source Code Pro', exact: true }).click()
    await page.assertVisible(
      page.getByRole('button', { name: 'Font: Source Code Pro Regular', exact: true })
    )
    await text.press('Control+Enter')
    await page.waitForURL(/\/en\/zines\/\d+\/edit$/, { timeout: 10000 })
    await page.reload()
    const download = await saveFile(page)
    const { document } = inspectFanzineArchive(await download.path())
    ctx.assert.include(document.pages[0].elements[0], {
      text: 'A new headline',
      fontFamily: 'fz-' + (await sha256Hex(regular)),
    })
  })

  test('a family without Bold falls back to {expected}')
    .with([
      { regularAvailable: true, expected: 'Regular' },
      { regularAvailable: false, expected: 'Black' },
    ])
    .run(async (ctx, { regularAvailable, expected }) => {
      useFakeDisk()
      const owner = await fontLibrary()
      await owner.add(black)
      await owner.add(italic)
      if (regularAvailable) await owner.add(regular)
      const { page } = await openCoverLibrary(ctx, owner.user)
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: 'Font: Outfit', exact: true }).click()
      await page.getByRole('option', { name: 'Source Code Pro', exact: true }).click()
      await page.assertVisible(
        page.getByRole('button', { name: 'Font: Source Code Pro ' + expected, exact: true })
      )
    })

  test('replacing the last library font with a built-in autosaves the new selection', async (ctx) => {
    useFakeDisk()
    const owner = await fontLibrary()
    await owner.add(regular)
    await ctx.browserContext.initiateSession({ domain: process.env.HOST })
    await ctx.browserContext.loginAs(owner.user)
    const page = await ctx.visit(ctx.route('localized.editor', { locale: 'en' }))
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    const text = page.getByLabel('Edit the zine text', { exact: true })
    await text.fill('A new headline')
    await page.getByRole('button', { name: 'Font: Outfit', exact: true }).click()
    await page.getByRole('option', { name: 'Source Code Pro', exact: true }).click()
    await page.getByRole('button', { name: 'Font: Source Code Pro Regular', exact: true }).click()
    await page.getByRole('option', { name: 'Anton', exact: true }).click()
    await text.press('Control+Enter')
    await page.waitForURL(/\/en\/zines\/\d+\/edit$/, { timeout: 10000 })
    await page.reload()
    const download = await saveFile(page)
    const { document } = inspectFanzineArchive(await download.path())
    ctx.assert.include(document.pages[0].elements[0], {
      text: 'A new headline',
      fontFamily: 'Anton',
    })
  })

  test('changing the cover font during the first upload still saves the latest selection', async (ctx) => {
    useFakeDisk()
    const owner = await fontLibrary()
    await owner.add(regular)
    const { page } = await openCoverLibrary(ctx, owner.user)
    page.setDefaultTimeout(6000)
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Font: Outfit', exact: true }).click()
    await page.getByRole('option', { name: 'Source Code Pro', exact: true }).click()
    const selected = page.getByRole('button', {
      name: 'Font: Source Code Pro Regular',
      exact: true,
    })
    await page.assertVisible(selected)

    const release = Promise.withResolvers<void>()
    ctx.cleanup(() => release.resolve())
    const upload = '**/zine-font-uploads'
    await page.route(upload, async (request) => {
      await release.promise
      await request.continue()
    })
    await Promise.all([page.waitForRequest(upload), saveToCloud(page)])
    await selected.click()
    await page.getByRole('option', { name: 'Anton', exact: true }).click()
    release.resolve()
    await page.waitForURL(/\/en\/zines\/\d+\/edit$/)
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    await page.reload()
    const download = await saveFile(page)
    const { document } = inspectFanzineArchive(await download.path())
    ctx.assert.include(document.pages[0].elements[0], { fontFamily: 'Anton' })
  })

  test('an editable download cannot capture the previous font while the selected face loads', async (ctx) => {
    const { page, release } = await startCoverFont(ctx)
    // Observe the first download across both attempts, including a late file
    // from the blocked click. The successful retry gives the test an endpoint.
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 15000 }),
      (async () => {
        await page.getByRole('button', { name: 'Save', exact: true }).click()
        await page.getByRole('menuitem', { name: 'Download .fanzine', exact: true }).click()
        await page
          .getByText('Wait for the font to load, then try again.', { exact: true })
          .waitFor()
        release.resolve()
        await page
          .getByRole('button', { name: 'Font: Source Code Pro Bold', exact: true })
          .waitFor()
        await saveFile(page, 5000)
      })(),
    ])
    ctx.assert.include(inspectFanzineArchive(await download.path()).document.pages[0].elements[0], {
      text: 'Live copy',
      fontFamily: 'fz-' + (await sha256Hex(new Uint8Array(bold))),
    })
  })

  test('New fanzine warns that a backup omits a font style still loading', async (ctx) => {
    await ctx.browserContext.route('**/sw.js*', (request) => request.abort())
    const { page, style } = await pickFamilyByKeyboard(ctx, [bold, regular])
    await saveFile(page)

    const release = Promise.withResolvers<void>()
    ctx.cleanup(() => release.resolve())
    await page.route(`**${ctx.route('my_fonts.index')}/*`, async (request) => {
      await release.promise
      await request.continue()
    })
    await style.selectOption({ label: 'Regular' })
    await page.getByText('Working…', { exact: true }).waitFor({ timeout: 5000 })
    await page.getByTestId('editor-file-menu').click()
    await page.getByRole('menuitem', { name: 'New fanzine', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'New fanzine', exact: true })
    await page.assertTextContains(dialog, 'The file doesn’t include your latest changes.')
    await page.assertNotExists(dialog.getByRole('button', { name: 'I have the file', exact: true }))
  })

  test('cloud saving waits for the selected face before creating a copy', async (ctx) => {
    const { page } = await startCoverFont(ctx)
    const writes = recordProjectWrites(page)
    await saveToCloud(page)
    await page
      .getByText('Wait for the font to load, then try again.', { exact: true })
      .waitFor({ timeout: 5000 })
    ctx.assert.isEmpty(writes)
  })

  test('Share waits for the selected face before offering to save', async (ctx) => {
    const { page } = await startCoverFont(ctx)
    await page.getByTestId('editor-share-btn').click()
    await page
      .getByText('Wait for the font to load, then try again.', { exact: true })
      .waitFor({ timeout: 5000 })
  })

  test('closing Settings on a phone lets the selected face finish loading', async (ctx) => {
    const { page, release } = await startCoverFont(ctx, true)
    await page.keyboard.press('Escape')
    const settings = page.getByRole('button', { name: 'Settings', exact: true })
    await page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 5000 })
    release.resolve()
    await settings.press('Enter')
    await page
      .getByRole('button', { name: 'Font: Source Code Pro Bold', exact: true })
      .waitFor({ timeout: 5000 })
  })

  test('the new text box keeps its original font when the cancelled request finishes', async (ctx) => {
    const page = await changeTextBoxWhileLoading(ctx)
    await page.assertVisible(page.getByRole('button', { name: 'Font: Outfit', exact: true }))
  })

  test('switching text boxes unblocks the download with both original faces intact', async (ctx) => {
    const page = await changeTextBoxWhileLoading(ctx)
    const download = await saveFile(page, 5000)
    const { document } = inspectFanzineArchive(await download.path())
    ctx.assert.deepEqual(
      document.pages[0].elements.map(({ text: copy, fontFamily }) => [copy, fontFamily]),
      [
        ['Live copy', 'Outfit'],
        ['Another box', 'Outfit'],
      ]
    )
  })

  test('the download omits the cancelled font from the bundled styles', async (ctx) => {
    const page = await changeTextBoxWhileLoading(ctx)
    const download = await saveFile(page, 5000)
    const { document } = inspectFanzineArchive(await download.path())
    ctx.assert.notProperty(document, 'fonts')
  })

  test('a stalled {endpoint} request makes Retry available')
    .with([{ endpoint: 'my_fonts.show' as const }, { endpoint: 'font_notices.show' as const }])
    .run(async (ctx, { endpoint }) => {
      const { page } = await startCoverFont(ctx, false, endpoint)
      await page.getByRole('button', { name: 'Retry', exact: true }).waitFor({ timeout: 15000 })
    })
    .timeout(25000)

  test('a stalled cover image cannot keep the selected font pending past the archive deadline', async (ctx) => {
    useFakeDisk()
    const owner = await fontLibrary()
    await owner.add(bold)
    await ctx.browserContext.route('**/sw.js*', (request) => request.abort())
    await ctx.browserContext.initiateSession({ domain: process.env.HOST })
    await ctx.browserContext.loginAs(owner.user)
    const photo = '/images/templates/photo-sunlit.webp'
    const release = Promise.withResolvers<void>()
    ctx.cleanup(() => release.resolve())
    await ctx.browserContext.route(`**${photo}`, async (request) => {
      await release.promise
      await request.continue()
    })
    const [, page] = await Promise.all([
      ctx.browserContext.waitForEvent('request', {
        predicate: (request) => request.url().endsWith(photo),
        timeout: 5000,
      }),
      ctx.visit(
        ctx.route('localized.editor', { locale: 'en' }, { qs: { template: 'photo-zine' } }),
        { waitUntil: 'domcontentloaded' }
      ),
    ])
    page.setDefaultTimeout(5000)
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    await page.getByRole('button', { name: 'Font: Outfit', exact: true }).click()
    const [font] = await owner.fonts()
    await page.clock.install()
    const [response] = await Promise.all([
      page.waitForResponse(ctx.route('my_fonts.show', { id: font.id })),
      page.getByRole('option', { name: 'Source Code Pro', exact: true }).click(),
    ])
    await response.finished()
    await page.getByText('Working…', { exact: true }).waitFor()
    await page.clock.runFor(31_000)
    await page.getByRole('button', { name: 'Retry', exact: true }).waitFor()
  })

  test('switching to the {layout} inspector keeps the pending face')
    .with([{ layout: 'desktop' }, { layout: 'mobile' }])
    .run(async (ctx, { layout }) => {
      const desktop = layout === 'desktop'
      const { page, release } = await startCoverFont(ctx, desktop)
      await page.setViewportSize(
        desktop ? { width: 1180, height: 820 } : { width: 820, height: 1180 }
      )
      if (desktop) await page.getByRole('dialog').waitFor({ state: 'hidden' })
      else await page.getByRole('button', { name: 'Settings', exact: true }).click()
      await page.getByRole('button', { name: 'Font: Outfit', exact: true }).waitFor()
      release.resolve()
      await page.getByRole('button', { name: 'Font: Source Code Pro Bold', exact: true }).waitFor()
    })

  test('the editor warns when a wider face would make the text box too tall', async (ctx) => {
    const page = await exceedTextHeight(ctx)
    await page.assertVisible(
      page.getByText(
        'This copy couldn’t reopen. Check the text and page content, then try again.',
        {
          exact: true,
        }
      )
    )
  })

  test('the editable copy keeps the original face when a wider font exceeds the text height limit', async (ctx) => {
    const page = await exceedTextHeight(ctx)
    const download = await saveFile(page, 5000)
    const { document } = inspectFanzineArchive(await download.path())
    ctx.assert.include(document.pages[0].elements[0], { fontFamily: 'Outfit', fontStyle: 'bold' })
  })

  test('the editor explains when font notices would push the document past 2 MiB', async (ctx) => {
    const page = await exceedDocumentSize(ctx)
    await page.assertVisible(
      page.getByText('This file exceeds an archive limit. Try fewer images or less page content.', {
        exact: true,
      })
    )
  })

  test('the original font stays selected when new notices would push the document past 2 MiB', async (ctx) => {
    const page = await exceedDocumentSize(ctx)
    await page.assertVisible(page.getByRole('button', { name: 'Font: Outfit', exact: true }))
  })

  test('typing during the archive check cannot push the new font past the document limit', async (ctx) => {
    const { page, trigger } = await exceedLimitWhileTyping(ctx)
    await page.assertVisible(trigger)
  })

  test('a rejected font leaves the text typed during the archive check intact', async (ctx) => {
    const { page, text, latest } = await exceedLimitWhileTyping(ctx)
    await page.assertInputValue(text, latest)
  })

  test('the editor explains the 100 MiB limit when a font would exceed it', async (ctx) => {
    const page = await exceedArchiveSize(ctx)
    await page.assertVisible(
      page.getByText('Each image can be up to 30 MiB. The .fanzine file can be up to 100 MiB.', {
        exact: true,
      })
    )
  })

  test('a face that would push the editable copy past 100 MiB leaves the old font in place', async (ctx) => {
    const page = await exceedArchiveSize(ctx)
    await page.assertVisible(page.getByRole('button', { name: 'Font: Outfit', exact: true }))
  })

  test('an accented family name survives an editable file round trip', async (ctx) => {
    useFakeDisk()
    const owner = await fontLibrary()
    await owner.add(namedFont('Cafe\u0301', 'Regular'))
    const { page } = await openCoverLibrary(ctx, owner.user)
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Font: Outfit', exact: true }).click()
    await page.getByRole('option', { name: 'Café', exact: true }).click({ timeout: 5000 })
    await page.assertVisible(page.getByRole('button', { name: 'Font: Café Regular', exact: true }))
    const download = await saveFile(page)
    const reopened = await reopenDownloadedCover(ctx, download)
    await reopened.assertVisible(
      reopened.getByRole('button', { name: 'Font: Café Regular', exact: true })
    )
  })
})

test.group('Legacy library fonts', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => () => limiter.clear(['memory']))

  test('My fonts previews a face accepted before whole-file checks', async (ctx) => {
    const { page, dialog } = await openLegacyFontLibrary(ctx, regular)
    await dialog
      .getByRole('button', { name: 'Preview Source Code Pro · Regular', exact: true })
      .click()
    await page.assertVisible(dialog.getByText('Aa Éé Ññ 123', { exact: true }))
  })

  test('a legacy {format} selection reopens with the chosen face')
    .with([
      { format: 'TTF', bytes: regular, style: 'Regular' },
      { format: 'OTF', bytes: italic, style: 'Italic' },
    ])
    .run(async (ctx, { bytes, style }) => {
      const download = await downloadCoverWithLegacyFont(ctx, bytes)
      const page = await reopenDownloadedCover(ctx, download)
      await page.assertVisible(
        page.getByRole('button', { name: 'Font: Source Code Pro ' + style, exact: true })
      )
    })

  test('a legacy export corrects only the adjustment and names the file by its new digest', async (ctx) => {
    const download = await downloadCoverWithLegacyFont(ctx, regular)
    const entries = await readZipArchive(readFileSync(await download.path()))
    const id = await sha256Hex(regular)
    const font = entries.find((entry) => entry.name === `fonts/${id}.ttf`)
    ctx.assert.deepEqual(font?.data, new Uint8Array(regular))
  })

  test('a checksum change after upload still fails the library integrity check', async (ctx) => {
    const { owner } = await libraryWithDamagedChecksum(regular)
    const { page } = await openCoverLibrary(ctx, owner.user)
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Font: Outfit', exact: true }).click()
    await page.getByRole('option', { name: 'Source Code Pro', exact: true }).click()
    await page.assertVisible(page.getByRole('alert').filter({ hasText: 'Source Code Pro Regular' }))
  })
})
