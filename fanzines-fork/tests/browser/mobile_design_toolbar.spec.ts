import { saveToCloud, saveFile } from '#tests/helpers/save_menu'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { useFakeDisk } from '#tests/helpers/drive'
import env from '#start/env'
import { UserFactory } from '#database/factories/user_factory'
import { addPhoto } from '#tests/helpers/mobile_design_toolbar'
import {
  createMinimalFanzineArchiveBytes,
  inspectFanzineArchive,
} from '#tests/helpers/fanzine_inspect'

test.group('Mobile design toolbar', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('retains the photo when the oldest of 31 edits leaves history', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 390, height: 844 })
    await addPhoto(page)
    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    const slider = page.getByRole('slider', { name: 'Opacity', exact: false })
    for (let i = 0; i < 30; i++) await slider.press('ArrowLeft')
    await page.assertInputValue(slider, '70')
    await page.keyboard.press('Escape')
    const undo = page.getByRole('button', { name: 'Undo', exact: true })
    for (let i = 0; i < 30; i++) await undo.click()
    await page.assertDisabled(undo)
    const download = await saveFile(page)
    const archive = inspectFanzineArchive(await download.path())
    assert.equal(archive.document.pages[0].elements[0].opacity, 1)
    assert.lengthOf(archive.assetPaths, 1)
    assert.isTrue(archive.allHashesValid)
  })

  test('opens a file on a phone without carrying over the previous photo or its history', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 390, height: 844 })
    await addPhoto(page)
    await page.getByRole('button', { name: 'Delete', exact: true }).click()
    const toolbar = page.getByTestId('editor-topbar')
    const undo = toolbar.getByRole('button', { name: 'Undo', exact: true })
    const redo = toolbar.getByRole('button', { name: 'Redo', exact: true })
    await undo.click()
    await page.assertNotDisabled(undo)
    await page.assertNotDisabled(redo)
    await page.getByRole('button', { name: 'More options', exact: true }).click()
    const [file] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('menuitem', { name: 'Open .fanzine…', exact: true }).click(),
    ])
    await file.setFiles({
      name: 'replacement.fanzine',
      mimeType: 'application/zip',
      buffer: Buffer.from(
        createMinimalFanzineArchiveBytes({ title: 'Replacement', coverText: 'New cover' })
      ),
    })
    await page.getByRole('button', { name: 'Discard changes and open', exact: true }).click()
    const restore = page.getByRole('status').getByRole('button', { name: 'Undo', exact: true })
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await page.assertNotExists(restore)
    await page.assertDisabled(undo)
    await page.assertDisabled(redo)
    const download = await saveFile(page)
    const archive = inspectFanzineArchive(await download.path())
    assert.isEmpty(archive.assetPaths)
    assert.equal(archive.manifest.title, 'Replacement')
  })

  test('uses the title from More options for the downloaded file', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 320, height: 568 })
    await page.getByRole('button', { name: '+ Text', exact: true }).click()
    await page.getByLabel('Edit the zine text', { exact: true }).fill('Cover')
    await page.getByRole('button', { name: 'More options', exact: true }).click()
    await page
      .getByRole('menuitem', { name: 'Rename fanzine Untitled fanzine', exact: true })
      .click()
    await page.getByLabel('Fanzine title', { exact: true }).fill('First issue')
    await page.getByRole('button', { name: 'Save name', exact: true }).click()
    const download = await saveFile(page)
    assert.equal(download.suggestedFilename(), 'first-issue.fanzine')
  })

  test('saves a signed-in design to a new cloud draft', async ({
    visit,
    route,
    browserContext,
  }) => {
    useFakeDisk()
    // WebKit rejects the default test cookie domain when it includes the port.
    await browserContext.initiateSession({ domain: env.get('HOST') })
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: '+ Text', exact: true }).click()
    await page.getByLabel('Edit the zine text', { exact: true }).fill('Mobile issue')
    const save = page.getByRole('button', { name: 'Save', exact: true })
    await saveToCloud(page)
    await page.assertPathMatches(/^\/en\/zines\/\d+\/edit$/)
    await page.assertVisible(save)
    await page.assertVisible(page.getByRole('status').filter({ hasText: 'Cloud · Saved' }))
    await page.assertNotExists(page.getByTestId('local-save-status'))
    await page.reload()
    await page.getByTestId('active-page').dblclick({ position: { x: 130, y: 92 } })
    await page.assertInputValue(
      page.getByLabel('Edit the zine text', { exact: true }),
      'Mobile issue'
    )
  })
})
