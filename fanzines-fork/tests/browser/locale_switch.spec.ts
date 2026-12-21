import { downloadByShortcut, saveToCloud } from '#tests/helpers/save_menu'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { useFakeDisk } from '#tests/helpers/drive'
import limiter from '@adonisjs/limiter/services/main'
import { UserFactory } from '#database/factories/user_factory'
import { openFailedDraft, openSavedDraft } from '#tests/helpers/cloud_editor'
import { createDraftZineForUser } from '#tests/helpers/zine_fixtures'

test.group('Language switching', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(async ({ context }) => {
    await context.browserContext.initiateSession({ domain: process.env.HOST })
    await context.browserContext.route('**/sw.js*', (request) => request.abort())
  })
  group.each.teardown(() => limiter.clear(['memory']))

  test('returns to a newly created cloud fanzine with one Back confirmation', async (ctx) => {
    useFakeDisk()
    await ctx.browserContext.loginAs(await UserFactory.create())
    const page = await ctx.visit(ctx.route('localized.editor', { locale: 'en' }))
    const title = page.getByTestId('editor-title-input')
    const status = page.getByTestId('cloud-save-status')
    await title.fill('First edition')
    await saveToCloud(page)
    await page.assertText(status, 'Saved')
    const original = new URL(page.url()).pathname
    await page.getByRole('button', { name: 'Language: English', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Français', exact: true }).click()
    await page.assertVisible(page.getByRole('button', { name: 'Langue: Français', exact: true }))
    await page.route('**/zines/*', (request) => request.abort('connectionfailed'), { times: 1 })
    await title.fill('Unsaved version')
    await title.press('Control+s')
    await page.assertText(status, 'Échec')
    await page.goBack()
    await page.getByRole('button', { name: 'Ignorer les modifications', exact: true }).click()
    await page.assertPath(original)
    await page.assertInputValue(title, 'First edition')
    await page.assertVisible(page.getByRole('button', { name: 'Language: English', exact: true }))
  })

  test('requires a new download for print changes before switching languages', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const title = page.getByLabel('Fanzine title', { exact: true })
    await title.fill('Fold lines')
    await Promise.all([page.waitForEvent('download'), downloadByShortcut(page)])
    await page.getByRole('button', { name: 'Review', exact: true }).click()
    const guides = page.getByRole('switch', { name: 'Cut and fold guides', exact: true })
    await guides.click()
    await page.getByRole('button', { name: 'Back to editing', exact: true }).click()
    await page.getByRole('button', { name: 'Language: English', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Français', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Leave the editor?', exact: true })
    await page.assertVisible(dialog)
    await page.assertNotExists(dialog.getByRole('button', { name: 'I have the file', exact: true }))
    await dialog.getByRole('button', { name: 'Stay', exact: true }).click()
    await page.assertPath(route('localized.editor', { locale: 'en' }))
    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page.assertNotChecked(guides)
  })

  test('keeps the saved document when switching language from the mobile editor menu', async ({
    browserContext,
    visit,
    route,
  }) => {
    const author = await UserFactory.create()
    const draft = await createDraftZineForUser(author, 'Night train')
    await browserContext.loginAs(author)
    const page = await visit(route('zines.edit', { id: draft.id }))
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByTestId('editor-file-menu').click()
    await page.getByRole('menuitem', { name: 'English', exact: true }).click()
    await page.assertPath(route('localized.zines.edit', { locale: 'en', id: draft.id }))
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.assertInputValue(page.getByTestId('editor-title-input'), draft.title)
  })

  test('switches to Spanish only after the first cloud save finishes', async ({
    browserContext,
    visit,
    route,
    assert,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const title = page.getByTestId('editor-title-input')
    await page.setViewportSize({ width: 1280, height: 844 })
    const trigger = page.getByRole('button', { name: 'Language: English', exact: true })
    const spanish = page.getByRole('menuitem', { name: 'Español', exact: true })
    const resume = Promise.withResolvers<void>()
    await page.route(
      '**/zines',
      async (request) => {
        await resume.promise
        await request.continue()
      },
      { times: 1 }
    )
    try {
      await Promise.all([page.waitForRequest('**/zines'), title.fill('First save')])
      await page.assertDisabled(trigger)
    } finally {
      resume.resolve()
    }
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    const savedPath = new URL(page.url()).pathname
    await trigger.click()
    await spanish.click()
    await page.assertPathMatches(/^\/zines\/\d+\/edit$/)
    assert.equal(new URL(page.url()).pathname, savedPath.slice('/en'.length))
    await page.assertInputValue(title, 'First save')
  })

  test('blocks switching until pending canvas text is committed and saved', async (ctx) => {
    useFakeDisk()
    const { page, status } = await openSavedDraft(ctx)
    const language = page.getByRole('button', { name: 'Language: English', exact: true })
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    const text = page.getByLabel('Edit the zine text', { exact: true })
    await text.fill('Original text')
    await text.press('Control+Enter')
    await page.assertText(status, 'Only in this tab')
    await page.assertText(status, 'Saved')
    await page.keyboard.press('Enter')
    await text.fill('Still typing')
    await page.assertDisabled(language)
    await text.press('Control+Enter')
    await page.assertText(status, 'Saved')
    await language.click()
    await page.getByRole('menuitem', { name: 'Français', exact: true }).click()
    await page.assertVisible(page.getByRole('button', { name: 'Langue: Français', exact: true }))
  })

  test('blocks switching while a dismissed conflict still needs resolution', async (ctx) => {
    useFakeDisk()
    const { page, title, editorPath } = await openSavedDraft(ctx)
    const other = await ctx.visit(editorPath)
    const otherTitle = other.getByTestId('editor-title-input')
    await otherTitle.fill('New revision')
    await otherTitle.press('Control+s')
    await other.assertText(other.getByTestId('cloud-save-status'), 'Saved')
    await title.fill('My revision')
    await title.press('Control+s')
    await page.assertVisible(page.getByTestId('cloud-conflict-modal'))
    await page.keyboard.press('Escape')
    await page.assertDisabled(page.getByRole('button', { name: 'Language: English', exact: true }))
    await page.assertInputValue(title, 'My revision')
  })

  test('blocks switching after a failed autosave on desktop and phone', async (ctx) => {
    const { page, title } = await openFailedDraft(ctx)
    await page.assertDisabled(page.getByRole('button', { name: 'Language: English', exact: true }))
    await page.assertInputValue(title, 'Keep this title')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByTestId('editor-file-menu').click()
    await page.assertDisabled(page.getByRole('menuitem', { name: 'Français', exact: true }))
  })

  test('warns before discarding tab edits on language change', async ({ visit, route }) => {
    const page = await visit(`${route('localized.editor', { locale: 'en' })}?draft=new`)
    const title = page.getByTestId('editor-title-input')
    await title.fill('Guest edition')
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await page.getByRole('button', { name: 'Language: English', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Français', exact: true }).click()
    await page.getByRole('button', { name: 'Stay', exact: true }).click()
    await page.assertInputValue(title, 'Guest edition')
    await page.getByRole('button', { name: 'Language: English', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Français', exact: true }).click()
    await page.getByRole('button', { name: 'Discard changes', exact: true }).click()
    await page.assertPath(route('localized.editor', { locale: 'fr' }))
    await page.assertInputValue(title, '')
    await page.assertNotExists(page.getByRole('dialog'))
  })

  test('keeps only the library page and page size in the account menu', async ({
    assert,
    browserContext,
    visit,
    route,
  }) => {
    const author = await UserFactory.create()
    await createDraftZineForUser(author, 'First edition')
    await createDraftZineForUser(author, 'Second edition')
    await browserContext.loginAs(author)
    const page = await visit(`${route('zines.index')}?page=2&perPage=1&other=ignored`)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: 'Cuenta', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Français', exact: true }).click()
    await page.assertPath(route('localized.zines.index', { locale: 'fr' }))
    assert.equal(new URL(page.url()).search, '?page=2&perPage=1')
    await page.assertVisible(page.getByRole('heading', { name: 'First edition', exact: true }))
    await page.assertNotExists(page.getByRole('heading', { name: 'Second edition', exact: true }))
  })
})
