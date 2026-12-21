import { saveToCloud, saveFile } from '#tests/helpers/save_menu'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { openSavedDraft } from '#tests/helpers/cloud_editor'
import { discardLocalDraft } from '#tests/helpers/draft_backup'
import { inspectFanzineArchive } from '#tests/helpers/fanzine_inspect'
import { seedBrowserDraft, recoverBrowserDraft } from '#tests/helpers/local_drafts'
import { addPhoto } from '#tests/helpers/mobile_design_toolbar'

test.group('Start a separate fanzine', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(async ({ context }) => {
    await context.browserContext.route('**/sw.js*', (request) => request.abort())
    await context.browserContext.initiateSession({ domain: process.env.HOST })
  })

  test('restores a discarded local title and photo with Undo', async ({ visit, route, assert }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByLabel('Fanzine title', { exact: true }).fill('Morning light')
    await page.setViewportSize({ width: 390, height: 844 })
    await addPhoto(page, '+ Photo')
    await page.assertVisible(page.getByRole('button', { name: 'Delete', exact: true }))
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await page.setViewportSize({ width: 1440, height: 768 })
    await page.assertNotExists(page.getByRole('button', { name: 'Reset zine', exact: true }))
    await discardLocalDraft(page)
    await page.assertVisible(page.getByRole('button', { name: 'Start blank', exact: true }))
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await page.assertInputValue(page.getByTestId('editor-title-input'), 'Morning light')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    const download = await saveFile(page)
    const archive = inspectFanzineArchive(await download.path())
    assert.equal(archive.manifest.title, 'Morning light')
    assert.lengthOf(archive.assetPaths, 1)
    assert.isTrue(archive.allHashesValid)
  })

  test('does not undo into the previous draft after naming the new one', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const title = page.getByLabel('Fanzine title', { exact: true })
    await title.fill('First edition')
    await discardLocalDraft(page)
    await page.assertInputValue(title, '')
    await title.fill('Next edition')
    await page.assertDisabled(page.getByRole('button', { name: 'Undo', exact: true }))
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'File', exact: true }).focus()
    await page.keyboard.press('Control+z')
    await page.assertInputValue(title, 'Next edition')
  })

  test('starts blank from the cloud while keeping a browser draft available separately', async (ctx) => {
    const { page, title } = await openSavedDraft(ctx)
    const local = await ctx.visit(ctx.route('localized.editor', { locale: 'en' }))
    await seedBrowserDraft(local, { owner: 'account' })
    await local.close()
    await page.getByTestId('editor-file-menu').click()
    await page.getByRole('menuitem', { name: 'New fanzine', exact: true }).click()
    await page.getByRole('button', { name: 'Start a new draft', exact: true }).click()
    await page.assertInputValue(title, '')
    await recoverBrowserDraft(page)
    await page.assertNotExists(page.getByTestId('cloud-save-status'))
  })

  test('keeps the original and its pending changes when starting a new draft', async (ctx) => {
    const { page, title, editorPath } = await openSavedDraft(ctx)
    const release = Promise.withResolvers<void>()
    await page.route(
      '**/zines/*',
      async (request) => {
        await release.promise
        await request.continue()
      },
      { times: 1 }
    )
    const dialog = page.getByRole('dialog', { name: 'New fanzine', exact: true })
    try {
      await title.fill('Final edition')
      await page.setViewportSize({ width: 1280, height: 800 })
      await page.getByTestId('editor-file-menu').click()
      await page.getByRole('menuitem', { name: 'New fanzine', exact: true }).click()
      await page.assertDisabled(dialog.getByRole('button', { name: 'Saving…', exact: true }))
      await page.assertNotExists(
        dialog.getByRole('button', { name: 'Discard and start over', exact: true })
      )
      await page.assertText(page.getByTestId('cloud-save-status'), 'Saving…')
    } finally {
      release.resolve()
    }
    await dialog.getByRole('button', { name: 'Start a new draft', exact: true }).click()
    await page.assertVisible(page.getByRole('button', { name: 'Start blank', exact: true }))
    await page.assertPath(ctx.route('localized.editor', { locale: 'en' }))
    await page.assertNotExists(page.getByTestId('cloud-save-status'))
    await page.getByRole('button', { name: 'Work in a file only', exact: true }).click()
    await title.fill('Independent issue')
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await page.goBack()
    await page.getByRole('button', { name: 'Discard changes', exact: true }).click()
    await page.assertPath(editorPath)
    await page.assertInputValue(title, 'Final edition')
    await page.reload()
    await page.assertInputValue(title, 'Final edition')
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
  })

  test('closes a stale discard prompt when the first cloud save finishes', async ({
    browserContext,
    visit,
    route,
  }) => {
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const title = page.getByLabel('Fanzine title', { exact: true })
    const release = Promise.withResolvers<void>()
    await page.route(
      '**/zines',
      async (request) => {
        await release.promise
        await request.continue()
      },
      { times: 1 }
    )
    try {
      await Promise.all([page.waitForRequest('**/zines'), title.fill('Saved while deciding')])
      await page.getByTestId('editor-file-menu').click()
      await page.getByRole('menuitem', { name: 'New fanzine', exact: true }).click()
      await page.assertVisible(
        page.getByRole('button', { name: 'Discard and start over', exact: true })
      )
    } finally {
      release.resolve()
    }
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    await page.assertNotExists(page.getByRole('dialog'))
    await page.reload()
    await page.assertInputValue(title, 'Saved while deciding')
  })

  test('keeps the cloud editor open if autosave fails during confirmation', async (ctx) => {
    const { page, title, status, editorPath } = await openSavedDraft(ctx)
    const release = Promise.withResolvers<void>()
    await page.route(
      '**/zines/*',
      async (request) => {
        await release.promise
        await request.abort('connectionfailed')
      },
      { times: 1 }
    )
    try {
      await title.fill('Still editing')
      await page.getByTestId('editor-file-menu').click()
      await page.getByRole('menuitem', { name: 'New fanzine', exact: true }).click()
      await page.assertVisible(page.getByRole('dialog', { name: 'New fanzine', exact: true }))
    } finally {
      release.resolve()
    }
    await page.assertText(status, 'Save failed')
    await page.assertNotExists(page.getByRole('dialog'))
    await page.assertPath(editorPath)
    await page.assertInputValue(title, 'Still editing')
    await page.assertVisible(page.getByRole('button', { name: 'Retry cloud save', exact: true }))
  })

  test('ends discard recovery after saving the blank draft via {method}')
    .with([{ method: 'File' }, { method: 'cloud' }])
    .run(async ({ browserContext, visit, route }, { method }) => {
      if (method === 'cloud') await browserContext.loginAs(await UserFactory.create())
      const page = await visit(route('localized.editor', { locale: 'en' }))
      const title = page.getByLabel('Fanzine title', { exact: true })
      await title.fill('Previous issue')
      await discardLocalDraft(page)
      const undo = page.getByRole('button', { name: 'Undo', exact: true })
      await page.assertNotDisabled(undo)
      const file = page.getByRole('button', { name: 'File', exact: true })
      if (method === 'cloud') {
        await saveToCloud(page)
        await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
      } else {
        await saveFile(page)
      }
      await page.assertDisabled(undo)
      await file.press('Control+z')
      await page.assertInputValue(title, '')
    })

  test('restores file-only work with Undo after a blank cloud creation fails', async ({
    browserContext,
    visit,
    route,
  }) => {
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const title = page.getByLabel('Fanzine title', { exact: true })
    await page.getByRole('button', { name: 'Work in a file only', exact: true }).click()
    await title.fill('Keep this issue')
    await discardLocalDraft(page)
    await page.route('**/zines', (request) => request.abort('connectionfailed'), { times: 1 })
    await saveToCloud(page)
    await page.assertText(page.getByTestId('cloud-save-status'), 'Save failed')
    const undo = page.getByRole('button', { name: 'Undo', exact: true })
    await page.assertNotDisabled(undo)
    await undo.click()
    await page.assertInputValue(title, 'Keep this issue')
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await page.assertNotExists(page.getByTestId('cloud-save-status'))
  })

  test('keeps the new draft and URL when Back is canceled or cannot load the original', async (ctx) => {
    const { page, title, editorPath } = await openSavedDraft(ctx)
    await page.getByTestId('editor-file-menu').click()
    await page.getByRole('menuitem', { name: 'New fanzine', exact: true }).click()
    await page.getByRole('button', { name: 'Start a new draft', exact: true }).click()
    await page.assertVisible(page.getByRole('button', { name: 'Start blank', exact: true }))
    await page.getByRole('button', { name: 'Work in a file only', exact: true }).click()
    await title.fill('Unsaved local draft')
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    const localPath = ctx.route('localized.editor', { locale: 'en' })
    await page.goBack()
    await page.getByRole('button', { name: 'Stay', exact: true }).click()
    await page.assertPath(localPath)
    await page.assertInputValue(title, 'Unsaved local draft')

    await page.route(
      (url) => url.pathname === editorPath,
      (request) => request.abort(),
      { times: 1 }
    )
    await page.goBack()
    await page.getByRole('button', { name: 'Discard changes', exact: true }).click()
    await page.assertVisible(
      page.getByText('Could not open the page. Your draft is still open.', { exact: true })
    )
    await page.assertPath(localPath)
    await page.assertInputValue(title, 'Unsaved local draft')
    await page.goBack()
    await page.getByRole('button', { name: 'Discard changes', exact: true }).click()
    await page.assertInputValue(title, 'Saved draft')
    await page.assertPath(editorPath)
  })
})
