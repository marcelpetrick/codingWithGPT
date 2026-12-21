import { test } from '@japa/runner'
import { openPhotoBackup } from '#tests/helpers/draft_backup'
import { inspectFanzineArchive } from '#tests/helpers/fanzine_inspect'
import { addPhoto } from '#tests/helpers/mobile_design_toolbar'

test.group('New fanzine backup', () => {
  test('includes a phone rename still in progress when backing up before Back', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.home', { locale: 'en' }))
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('link', { name: 'Make my zine', exact: true }).click()
    await page.getByTestId('editor-file-menu').click()
    await page
      .getByRole('menuitem', { name: 'Rename fanzine Untitled fanzine', exact: true })
      .click()
    const title = page.getByLabel('Fanzine title', { exact: true })
    await title.fill('Still naming')
    await page.goBack()
    const dialog = page.getByRole('dialog', { name: 'Leave the editor?', exact: true })
    await page.assertVisible(dialog)
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: 'Download .fanzine backup', exact: true }).click(),
    ])
    assert.equal(inspectFanzineArchive(await download.path()).manifest.title, 'Still naming')
    await page.keyboard.press('Escape')
    await page.assertNotExists(dialog)
    await page.assertInputValue(title, 'Still naming')
  })

  test('backs up the title, text and photo before leaving for Home on a phone', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByLabel('Fanzine title', { exact: true }).fill('Morning edition')
    await page.setViewportSize({ width: 320, height: 568 })
    await addPhoto(page, '+ Photo')
    await page.assertVisible(page.getByRole('button', { name: 'Delete', exact: true }))
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: '+ Text', exact: true }).click()
    const text = page.getByLabel('Edit the zine text', { exact: true })
    await text.fill('Sunrise at seven')
    await text.press('Control+Enter')
    await page.assertNotVisible(text)
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await page.getByRole('link', { name: 'Fanzines home', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Leave the editor?', exact: true })
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: 'Download .fanzine backup', exact: true }).click(),
    ])
    assert.equal(download.suggestedFilename(), 'morning-edition.fanzine')
    const archive = inspectFanzineArchive(await download.path())
    assert.equal(archive.manifest.title, 'Morning edition')
    assert.isTrue(archive.allHashesValid)
    assert.lengthOf(archive.assetPaths, 1)
    assert.include(JSON.stringify(archive.document.pages[0]), 'Sunrise at seven')
    assert.include(JSON.stringify(archive.document.pages[0]), 'asset:')
  })

  test('retries a failed backup in place without duplicate notifications', async (ctx) => {
    const { page, dialog, backup, photo } = await openPhotoBackup(ctx)
    await page.route(photo, (request) => request.abort(), { times: 1 })
    await backup.click()
    await page.assertTextContains(dialog.getByRole('status'), 'Could not create a backup')
    await page.assertNotExists(page.getByText('Could not save .fanzine', { exact: true }))
    const [download] = await Promise.all([page.waitForEvent('download'), backup.click()])
    const archive = inspectFanzineArchive(await download.path())
    ctx.assert.isAbove(archive.assetPaths.length, 0)
    ctx.assert.isTrue(archive.allHashesValid)
    await page.assertTextContains(dialog.getByRole('status'), 'Download started · Check your files')
  })

  test('only discards a backed-up draft on explicit confirmation', async ({ visit, route }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const title = page.getByLabel('Fanzine title', { exact: true })
    await title.fill('Last edition')
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await page.setViewportSize({ width: 1440, height: 800 })
    const menu = page.getByTestId('editor-file-menu')
    const start = page.getByRole('menuitem', { name: 'New fanzine', exact: true })
    await menu.click()
    await start.click()
    const dialog = page.getByRole('dialog', { name: 'New fanzine', exact: true })
    await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: 'Download .fanzine backup', exact: true }).click(),
    ])
    await dialog.getByRole('button', { name: 'Close', exact: true }).click()
    await menu.click()
    await start.click()
    await page.assertText(dialog.getByRole('status'), '')
    await dialog.getByRole('button', { name: 'Discard and start over', exact: true }).click()
    await page.assertNotExists(dialog)
    await page.assertVisible(page.getByRole('button', { name: 'Start blank', exact: true }))
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await page.reload()
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.assertInputValue(title, '')
  })

  test('blocks discard until a stalled backup times out', async (ctx) => {
    const { page, dialog, backup, photo } = await openPhotoBackup(ctx)
    const discard = dialog.getByRole('button', { name: 'Discard and start over', exact: true })
    await page.clock.install()
    const release = Promise.withResolvers<void>()
    await page.route(
      photo,
      async (request) => {
        await release.promise
        await request.abort()
      },
      { times: 1 }
    )

    try {
      await Promise.all([page.waitForRequest(photo), backup.press('Enter')])
      await page.assertDisabled(backup)
      await page.assertDisabled(discard)
      await page.keyboard.press('Enter')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Tab')
      await page.assertVisible(backup.and(page.locator(':focus')))
      await page.clock.fastForward(31_000)
      await page.assertNotDisabled(discard)
      await page.assertNotDisabled(backup)
      await page.assertTextContains(dialog.getByRole('status'), 'Could not create a backup')
    } finally {
      release.resolve()
    }
  })

  test('refuses to download a backup whose text box is too tall to reopen', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    const text = page.getByLabel('Edit the zine text', { exact: true })
    await text.fill('Line\n'.repeat(300))
    await text.press('Control+Enter')
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await page.getByTestId('editor-file-menu').click()
    await page.getByRole('menuitem', { name: 'New fanzine', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'New fanzine', exact: true })
    const downloads: string[] = []
    page.on('download', (file) => downloads.push(file.suggestedFilename()))
    await dialog.getByRole('button', { name: 'Download .fanzine backup', exact: true }).click()
    await page.assertTextContains(dialog.getByRole('status'), 'Could not create a backup')
    await dialog.getByRole('button', { name: 'Keep my zine', exact: true }).click()
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    assert.isEmpty(downloads)
  })
})
