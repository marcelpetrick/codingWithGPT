import { saveToCloud, saveFile } from '#tests/helpers/save_menu'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { useFakeDisk } from '#tests/helpers/drive'
import env from '#start/env'
import { UserFactory } from '#database/factories/user_factory'
import { addPhoto } from '#tests/helpers/mobile_design_toolbar'
import { inspectFanzineArchive } from '#tests/helpers/fanzine_inspect'

test.group('Canvas history', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('keeps a deleted photo and both history directions across tablet rotation', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const undo = page.getByRole('button', { name: 'Undo', exact: true })
    const redo = page.getByRole('button', { name: 'Redo', exact: true })
    await page.setViewportSize({ width: 768, height: 1024 })
    await addPhoto(page)
    await page.getByRole('button', { name: 'Delete', exact: true }).click()
    await page.setViewportSize({ width: 1024, height: 768 })
    await page.assertVisible(page.getByText('0 of 8 pages', { exact: true }))
    await undo.click()
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    await page.assertNotDisabled(undo)

    await page.setViewportSize({ width: 768, height: 1024 })
    await page.assertNotDisabled(undo)
    await redo.click()
    await page.assertDisabled(redo)
    const empty = await saveFile(page)
    assert.isEmpty(inspectFanzineArchive(await empty.path()).assetPaths)
    await page.keyboard.press('Control+z')
    const download = await saveFile(page)
    const archive = inspectFanzineArchive(await download.path())
    assert.lengthOf(archive.assetPaths, 1)
    assert.isTrue(archive.allHashesValid)
  })

  test('branches from a desktop edit after undo and redo shortcuts', async ({ visit, route }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const undo = page.getByRole('button', { name: 'Undo', exact: true })
    const redo = page.getByRole('button', { name: 'Redo', exact: true })
    await page.assertDisabled(undo)
    await page.getByRole('button', { name: 'Shape', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Circle', exact: true }).click()
    await page.keyboard.press('Control+z')
    await page.assertVisible(page.getByText('0 of 8 pages', { exact: true }))
    await page.assertDisabled(undo)
    await page.keyboard.press('Control+Shift+z')
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    await page.assertDisabled(redo)
    await undo.click()
    await page.assertNotDisabled(redo)
    await page.getByRole('button', { name: 'Shape', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Rectangle', exact: true }).click()
    await page.assertDisabled(redo)
  })

  test('undoes a continuous opacity drag in one step', async ({ visit, route, assert }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.getByRole('button', { name: 'Shape', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Circle', exact: true }).click()
    const slider = page.getByRole('slider', { name: 'Opacity', exact: false })
    await slider.scrollIntoViewIfNeeded()
    const box = (await slider.boundingBox())!
    const y = box.y + box.height / 2
    await page.mouse.move(box.x + box.width - 8, y)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 3, y, { steps: 12 })
    await page.keyboard.press('Control+z')
    await page.mouse.up()
    await page.assertVisible(slider)
    assert.isBelow(Number(await slider.inputValue()), 75)

    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await page.setViewportSize({ width: 390, height: 844 })
    const download = await saveFile(page)
    const archive = inspectFanzineArchive(await download.path())
    assert.equal(archive.document.pages[0].elements[0].opacity, 1)
  })

  test('leaves undo to the inline text editor', async ({ visit, route }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    const text = page.getByLabel('Edit the zine text', { exact: true })
    await text.press('ArrowRight')
    await text.pressSequentially('!')
    await page.assertInputValue(text, 'Type here!')
    await text.press('ControlOrMeta+z')
    await page.assertInputValue(text, 'Type here')
    await page.assertDisabled(page.getByRole('button', { name: 'Redo', exact: true }))
  })

  test('ignores canvas shortcuts while a dialog is open', async ({ visit, route }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByRole('button', { name: 'Shape', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Circle', exact: true }).click()
    await page.getByRole('button', { name: 'Templates', exact: true }).click()
    await page.assertVisible(page.getByRole('dialog', { name: '8-page starters', exact: true }))
    await page.keyboard.press('Control+z')
    await page.keyboard.press('Escape')
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    await page.assertDisabled(page.getByRole('button', { name: 'Redo', exact: true }))
  })

  test('ignores canvas shortcuts during review', async ({ visit, route }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByRole('button', { name: 'Shape', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Circle', exact: true }).click()
    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page.assertVisible(page.getByTestId('sheet-preview'))
    await page.keyboard.press('Control+z')
    await page.getByRole('button', { name: 'Back to editing', exact: true }).click()
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    await page.assertDisabled(page.getByRole('button', { name: 'Redo', exact: true }))
  })

  test('autosaves an undo after the first cloud save without rewinding the title', async ({
    visit,
    route,
    browserContext,
  }) => {
    useFakeDisk()
    await browserContext.initiateSession({ domain: env.get('HOST') })
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.getByRole('button', { name: 'Shape', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Circle', exact: true }).click()
    const title = page.getByLabel('Fanzine title', { exact: true })
    await title.fill('First edition')
    await saveToCloud(page)
    const status = page.getByTestId('cloud-save-status')
    await page.assertText(status, 'Saved')
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await page.assertText(status, 'Only in this tab')
    await page.assertText(status, 'Saved')
    await page.reload()
    await page.assertInputValue(title, 'First edition')
    await page.assertVisible(page.getByText('0 of 8 pages', { exact: true }))
    await page.assertDisabled(page.getByRole('button', { name: 'Redo', exact: true }))
  })

  test('undoes a font size change and the fitted text height together', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    await page.getByLabel('Edit the zine text', { exact: true }).press('Control+Enter')
    const size = page.getByRole('spinbutton', { name: 'Size pt', exact: true })
    await size.fill('45')
    await size.press('Enter')
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await page.setViewportSize({ width: 390, height: 844 })
    const download = await saveFile(page)
    const archive = inspectFanzineArchive(await download.path())
    assert.include(archive.document.pages[0].elements[0], { fontSize: 64, height: 180 })
  })

  test('protects a new background from a layout that was already undone', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByRole('tab', { name: 'Layouts', exact: true }).click()
    await page
      .getByRole('button', { name: 'Add Manifesto cover to the front cover', exact: true })
      .click()
    const toastUndo = page.getByRole('status').getByRole('button', { name: 'Undo', exact: true })
    await page.assertVisible(toastUndo)
    await page.keyboard.press('Control+z')
    await page.assertVisible(page.getByText('0 of 8 pages', { exact: true }))
    await page.getByRole('tab', { name: 'Page', exact: true }).click()
    const yellow = page.getByRole('radio', { name: 'Acid yellow', exact: true })
    await yellow.click({ force: true })
    assert.isFalse(await toastUndo.isVisible())
    assert.isTrue(await yellow.isChecked())
  })
})
