import { downloadAfterReset, lettering } from '#tests/helpers/font_exports'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import drive from '@adonisjs/drive/services/main'
import { useFakeGoogleOAuth } from '#tests/helpers/fake_google_oauth'
import {
  createMinimalFanzineArchiveBytes,
  inspectFanzineArchive,
} from '#tests/helpers/fanzine_inspect'
import {
  DIGITAL_LANDSCAPE_WIDTH_PT,
  DIGITAL_PAGE_HEIGHT_PT,
  inspectPdf,
} from '#tests/helpers/pdf_inspect'
import { setupPublishedZine } from '#tests/helpers/zine_fixtures'

test.group('Review exports', () => {
  test('confirms a blank A4 PDF from the phone toolbar', async ({ visit, route, assert }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 320, height: 640 })
    await page.getByRole('button', { name: 'Review', exact: true }).click()

    await page
      .getByTestId('editor-topbar')
      .getByRole('button', { name: 'Download A4 PDF', exact: true })
      .click()
    const warning = page.getByRole('dialog', { name: 'Download a blank file?', exact: true })
    await page.assertVisible(warning)
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      warning.getByRole('button', { name: 'Download A4 PDF', exact: true }).press('Enter'),
    ])
    await page.assertVisible(page.getByText('Blank file downloaded', { exact: true }))
    await page.assertNotExists(page.getByRole('dialog'))
    assert.equal(download.suggestedFilename(), 'fanzine-a4.pdf')
    const path = await download.path()
    assert.isNotNull(path)
    const pdf = inspectPdf(path!)
    assert.equal(pdf.pageCount, 1)
    assert.equal(pdf.pages[0].orientation, 'landscape')
    assert.closeTo(pdf.pages[0].widthPt, DIGITAL_LANDSCAPE_WIDTH_PT, 0.5)
    assert.closeTo(pdf.pages[0].heightPt, DIGITAL_PAGE_HEIGHT_PT, 0.5)
  })

  test('downloads one A4 sheet from a folded preview after switching formats', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: '+ Text', exact: true }).click()
    await page.getByLabel('Edit the zine text', { exact: true }).fill('Cover')
    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page.getByRole('radio', { name: 'Digital PDF', exact: true }).check()
    await page.getByRole('radio', { name: 'Print & fold (A4)', exact: true }).check()
    await page.assertVisible(page.getByTestId('sheet-preview'))
    await page.getByRole('button', { name: 'After folding', exact: true }).click()
    await page.assertVisible(page.getByTestId('reader-preview'))

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download A4 PDF', exact: true }).click(),
    ])
    assert.equal(download.suggestedFilename(), 'fanzine-a4.pdf')
    const pdf = inspectPdf((await download.path())!)
    assert.equal(pdf.pageCount, 1)
    assert.equal(pdf.pages[0].orientation, 'landscape')
    assert.closeTo(pdf.pages[0].widthPt, DIGITAL_LANDSCAPE_WIDTH_PT, 0.5)
    assert.closeTo(pdf.pages[0].heightPt, DIGITAL_PAGE_HEIGHT_PT, 0.5)
    await page.assertVisible(page.getByRole('dialog', { name: 'Your zine is ready', exact: true }))
  })

  test('cancels blank A4 by keyboard and downloads only the confirmed digital spreads', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1024, height: 768 })
    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page.getByRole('button', { name: 'After folding', exact: true }).press('Enter')
    const action = page.getByRole('button', { name: 'Download A4 PDF', exact: true })
    const warning = page.getByRole('dialog', { name: 'Download a blank file?', exact: true })
    const downloads: string[] = []
    page.on('download', (file) => downloads.push(file.suggestedFilename()))
    await action.press('Enter')
    await page.assertVisible(warning)
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Escape')
    await page.assertNotExists(warning)
    await page.assertVisible(page.getByTestId('reader-page-front-cover'))
    await page.keyboard.press('Enter')
    await warning.getByRole('button', { name: 'Cancel', exact: true }).click()
    await page.assertNotExists(warning)
    // Wait through another real export so a delayed download from Cancel cannot go unnoticed.
    await page.getByRole('radio', { name: 'Digital PDF', exact: true }).check()
    await page.getByRole('button', { name: '5 spreads', exact: true }).click()
    const digital = { name: 'Download digital PDF', exact: true }
    await page.getByRole('button', digital).click()
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      warning.getByRole('button', digital).click(),
    ])
    await page.assertVisible(page.getByText('Blank file downloaded', { exact: true }))
    assert.deepEqual(downloads, ['fanzine-digital-spreads.pdf'])
    const pdf = inspectPdf((await download.path())!)
    assert.deepEqual(
      pdf.pages.map((item) => item.orientation),
      ['portrait', 'landscape', 'landscape', 'landscape', 'portrait']
    )
  })

  test('warns when the only imported content is whitespace', async ({ visit, route }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const archive = createMinimalFanzineArchiveBytes({ title: 'Blank draft', coverText: '   ' })
    await page.getByTestId('fanzine-file-input').setInputFiles({
      name: 'blank.fanzine',
      mimeType: 'application/vnd.fanzines+zip',
      buffer: Buffer.from(archive),
    })
    await page.assertVisible(page.getByText('Opened Blank draft', { exact: true }))
    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page.assertVisible(page.getByText('0 of 8 pages have content', { exact: true }))
    await page.getByRole('button', { name: 'Download A4 PDF', exact: true }).click()
    await page.assertVisible(
      page.getByRole('dialog', { name: 'Download a blank file?', exact: true })
    )
  })

  test('saves an editable backup from mobile review with a different export selected', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(`${route('localized.editor', { locale: 'en' })}?template=collage-punk`)
    await page.setViewportSize({ width: 360, height: 740 })
    await page.assertVisible(page.getByText('Starter applied: Collage punk', { exact: true }))
    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page.getByRole('radio', { name: 'Digital PDF', exact: true }).check()
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Save editable .fanzine', exact: true }).click(),
    ])
    assert.equal(download.suggestedFilename(), 'fanzine.fanzine')
    const archive = inspectFanzineArchive((await download.path())!)
    assert.isTrue(archive.allHashesValid)
    assert.isTrue(archive.allCrcsValid)
    assert.lengthOf(archive.document.pages, 8)
    const cover = archive.document.pages.find((item) => item.id === 'front-cover')
    assert.isTrue(
      cover?.elements.some((element) => element.type === 'text' && element.text === 'CUT &\nPASTE')
    )
  })

  const resetDrafts = [
    { draft: 'a blank draft', reopen: false },
    { draft: 'the same file reopened', reopen: true },
  ]

  test('keeps the reviewed background when a pending PDF resumes with {draft}')
    .with(resetDrafts)
    .run(async (ctx, { reopen }) => {
      const { cover } = await downloadAfterReset(ctx, reopen)
      ctx.assert.equal(cover.centerHex, '#c81e1e')
    })
    .tags(['@font-exports'])

  test('preserves bundled lettering when a pending PDF resumes with {draft}')
    .with(resetDrafts)
    .run(async (ctx, { reopen }) => {
      const { cover } = await downloadAfterReset(ctx, reopen)
      const ink = lettering((x, y) => cover.sample(x / 1000, y / 1414))
      ctx.assert.isBelow(ink.wrapped, 80)
      ctx.assert.isAbove(ink.accentHeight, 10)
    })
    .tags(['@font-exports'])

  test('keeps the download dialog closed when the reviewed draft was reset', async (ctx) => {
    const { page } = await downloadAfterReset(ctx, false)
    await page.assertNotExists(page.getByRole('dialog'))
  }).tags(['@font-exports'])

  test('returns a guest to link sharing after sign-in from review', async ({ visit, route }) => {
    using fakeDisk = drive.fake('fs')
    void fakeDisk
    useFakeGoogleOAuth()
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.getByRole('button', { name: 'Text', exact: true }).first().click()
    await page.getByLabel('Edit the zine text', { exact: true }).fill('Review link')
    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page.getByRole('button', { name: 'Share a link', exact: true }).click()
    await page.getByRole('button', { name: 'Sign in to save and share', exact: true }).click()
    await page.assertVisible(
      page
        .getByRole('dialog', { name: 'Share digital fanzine', exact: true })
        .getByRole('button', { name: 'Publish link', exact: true })
    )
  }).setup(() => testUtils.db().truncate())

  test('offers {action} for a published zine in mobile review')
    .with([
      { edited: false, action: 'Share a link', status: 'Unlisted link' },
      { edited: true, action: 'Update link', status: 'Unpublished changes' },
    ])
    .setup(() => testUtils.db().truncate())
    .run(async ({ visit, route, browserContext }, { edited, action, status }) => {
      const { author, zine } = await setupPublishedZine()
      // Start with a server-issued session cookie so WebKit retains the login.
      await browserContext.request.get(route('localized.sessions.create', { locale: 'en' }))
      await browserContext.loginAs(author)
      const editor = route('localized.zines.edit', { locale: 'en', id: zine.id })
      const page = await visit(editor)
      await page.assertPath(editor)
      await page.setViewportSize({ width: 360, height: 740 })
      await page.getByRole('button', { name: 'Review', exact: true }).click()
      if (edited) {
        await page.getByRole('switch', { name: 'Cut and fold guides', exact: true }).click()
      }

      await page.getByRole('button', { name: action, exact: true }).click()
      const dialog = page.getByRole('dialog', { name: 'Share digital fanzine', exact: true })
      await page.assertVisible(dialog.getByText(status, { exact: true }))
    })
})
