import { recordProjectWrites, saveFile } from '#tests/helpers/save_menu'
import { inspectFanzineArchive } from '#tests/helpers/fanzine_inspect'
import { loseNextCreationResponse, openSavedDraft } from '#tests/helpers/cloud_editor'
import { setupPublishedZine } from '#tests/helpers/zine_fixtures'
import { addPhoto } from '#tests/helpers/mobile_design_toolbar'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import limiter from '@adonisjs/limiter/services/main'
import { UserFactory } from '#database/factories/user_factory'
import { useFakeDisk } from '#tests/helpers/drive'

test.group('First edit', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(async ({ context }) => {
    await context.browserContext.initiateSession({ domain: process.env.HOST })
    await context.browserContext.route('**/sw.js*', (request) => request.abort())
    return () => limiter.clear(['memory'])
  })

  test('Home starts one private fanzine with the edits made during creation', async ({
    browserContext,
    visit,
    route,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const library = route('localized.zines.index', { locale: 'en' })
    const page = await visit(route('localized.home', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.getByRole('link', { name: 'Make my zine', exact: true }).first().click()
    await page.assertVisible(page.getByText('Save to cloud on first edit', { exact: true }))
    const before = await visit(library)
    await before.assertVisible(before.getByTestId('zines-empty'))
    const title = page.getByTestId('editor-title-input')
    const status = page.getByTestId('cloud-save-status')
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
      await Promise.all([page.waitForRequest('**/zines'), title.fill('First title')])
      await page.assertPath(route('localized.editor', { locale: 'en' }))
      await title.fill('Last title')
      await page.getByRole('button', { name: 'Shape', exact: true }).click()
      await page.getByRole('menuitem', { name: 'Circle', exact: true }).click()
      await page.assertText(status, 'Saving…')
    } finally {
      release.resolve()
    }
    await page.assertText(status, 'Saved')
    await page.assertPathMatches(/^\/en\/zines\/\d+\/edit$/)
    await before.reload()
    await before.assertElementsCount(before.getByRole('article'), 1)
    await before.assertVisible(before.getByText('Private draft', { exact: true }))
    await before.getByRole('heading', { name: 'Last title', exact: true }).getByRole('link').click()
    await before.assertInputValue(before.getByTestId('editor-title-input'), 'Last title')
    await before.assertVisible(before.getByText('1 of 8 pages', { exact: true }))
    await before.assertUrl(page.url())
  })

  test('Share on a phone waits for the first autosave already in progress', async ({
    browserContext,
    visit,
    route,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 390, height: 844 })
    const release = Promise.withResolvers<void>()
    await page.route('**/zines', async (request) => {
      await release.promise
      await request.continue()
    })
    const share = page.getByRole('dialog', { name: 'Share digital fanzine', exact: true })
    try {
      await page.getByRole('button', { name: '+ Text', exact: true }).click()
      const text = page.getByLabel('Edit the zine text', { exact: true })
      await text.fill('Ready for review')
      await Promise.all([page.waitForRequest('**/zines'), text.press('Control+Enter')])
      await page.getByTestId('editor-file-menu').click()
      await page.getByRole('menuitem', { name: 'Share', exact: true }).click()
      await page.assertText(page.getByTestId('cloud-save-status'), 'Saving…')
      await page.assertNotExists(share)
    } finally {
      release.resolve()
    }
    await page.assertVisible(share)
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    const library = await visit(route('localized.zines.index', { locale: 'en' }))
    await library.assertElementsCount(library.getByRole('article'), 1)
    await library.assertVisible(library.getByText('Private draft', { exact: true }))
  })

  test('file-only work from My fanzines stays off the network on a phone after reconnect', async ({
    browserContext,
    visit,
    route,
    assert,
  }) => {
    await browserContext.loginAs(await UserFactory.create())
    const library = route('localized.zines.index', { locale: 'en' })
    const page = await visit(library)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.clock.install()
    const writes = recordProjectWrites(page)
    await page.getByRole('link', { name: 'New fanzine', exact: true }).click()
    await page.assertVisible(page.getByText('Save to cloud on first edit', { exact: true }))
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    const menu = page.getByRole('menu', { name: 'Save', exact: true })
    await page.assertVisible(menu.getByText('Download .fanzine', { exact: true }))
    await page.assertVisible(menu.getByText('Save to cloud', { exact: true }))
    await menu.getByRole('menuitem', { name: 'Work in a file only', exact: true }).click()
    await browserContext.setOffline(true)
    await addPhoto(page)
    await page.assertVisible(page.getByRole('button', { name: 'Delete', exact: true }))
    await browserContext.setOffline(false)
    await page.clock.fastForward('01:00')
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await page.keyboard.press('Control+s')
    await page.assertVisible(page.getByRole('menuitem', { name: 'Download .fanzine', exact: true }))
    await page.keyboard.press('Escape')
    const reopened = await visit(library)
    await reopened.assertVisible(reopened.getByTestId('zines-empty'))
    assert.isEmpty(writes)
  })

  test('a {source} stays a preview until the first print change')
    .with([{ source: 'template' }, { source: 'Remix' }])
    .run(async ({ browserContext, visit, route, assert }, { source }) => {
      useFakeDisk()
      const { publication } = await setupPublishedZine({ allowDownloadFanzine: true })
      await browserContext.loginAs(await UserFactory.create())
      const page = await visit(
        source === 'Remix'
          ? route('published_zines.show', { publicId: publication.publicId })
          : route('localized.home', { locale: 'en' })
      )
      await page.clock.install()
      const writes = recordProjectWrites(page)
      if (source === 'Remix') await page.getByTestId('reader-remix-btn').click()
      else await page.getByRole('link', { name: 'Photo zine', exact: false }).click()
      await page.assertVisible(page.getByText('Save to cloud on first edit', { exact: true }))
      await page.getByRole('button', { name: 'Review', exact: true }).click()
      const guides = page.getByRole('switch', { name: 'Cut and fold guides', exact: true })
      await page.assertChecked(guides)
      await page.clock.fastForward('01:00')
      await page.assertVisible(page.getByText('Save to cloud on first edit', { exact: true }))
      assert.isEmpty(writes)
      await guides.click()
      await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
      await page.reload()
      await page.getByRole('button', { name: 'Review', exact: true }).click()
      await page.assertNotChecked(guides)
    })

  test('an online start keeps its cloud destination when the first edit happens offline', async ({
    assert,
    browserContext,
    visit,
    route,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.zines.index', { locale: 'en' }))
    await page.getByRole('link', { name: 'New fanzine', exact: true }).click()
    await page.assertVisible(page.getByText('Save to cloud on first edit', { exact: true }))
    const writes = recordProjectWrites(page)
    await page.clock.install()
    await browserContext.setOffline(true)
    const title = page.getByTestId('editor-title-input')
    await title.fill('Offline first edit')
    await page.clock.fastForward('01:00')
    assert.isEmpty(writes)
    await page.assertVisible(page.getByText('Only in this tab', { exact: true }))
    await browserContext.setOffline(false)
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    await page.reload()
    await page.assertInputValue(title, 'Offline first edit')
  })

  test('New after file-only work defaults to cloud again', async ({
    browserContext,
    visit,
    route,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const title = page.getByTestId('editor-title-input')
    await title.press('Meta+s')
    const menu = page.getByRole('menu', { name: 'Save', exact: true })
    await menu.getByRole('menuitem', { name: 'Work in a file only', exact: true }).click()
    await title.fill('File only')
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await page.getByTestId('editor-file-menu').click()
    await page.getByRole('menuitem', { name: 'New fanzine', exact: true }).click()
    await page.getByRole('button', { name: 'Discard and start over', exact: true }).click()
    await page.assertVisible(page.getByText('Save to cloud on first edit', { exact: true }))
    await title.fill('New cloud project')
    const status = page.getByTestId('cloud-save-status')
    await page.assertText(status, 'Saved')
    await page.reload()
    await page.assertInputValue(title, 'New cloud project')
  })

  test('the save shortcut sends cloud edits without waiting for autosave', async (ctx) => {
    const { page, title, status } = await openSavedDraft(ctx)
    const start = new Date('2026-01-01T10:00:00Z')
    await page.clock.install({ time: start })
    await page.clock.pauseAt(new Date('2026-01-01T10:01:00Z'))
    await title.fill('Second edit')
    await page.assertText(status, 'Only in this tab')
    await title.press('Meta+s')
    await page.assertNotExists(page.getByRole('menu', { name: 'Save', exact: true }))
    await page.assertText(status, 'Saved')
    await page.clock.resume()
    await page.reload()
    await page.assertInputValue(title, 'Second edit')
  })

  test('a phone can retry a lost first autosave without duplicating the private copy', async (ctx) => {
    useFakeDisk()
    await ctx.browserContext.loginAs(await UserFactory.create())
    const library = ctx.route('localized.zines.index', { locale: 'en' })
    const page = await ctx.visit(library)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('link', { name: 'New fanzine', exact: true }).click()
    await loseNextCreationResponse(page)
    await page.getByRole('button', { name: '+ Text', exact: true }).click()
    const text = page.getByLabel('Edit the zine text', { exact: true })
    await text.fill('First edition')
    await text.press('Control+Enter')
    const status = page.getByTestId('cloud-save-status')
    await page.assertText(status, 'Save failed')
    await page.assertPath(ctx.route('localized.editor', { locale: 'en' }))
    await page.getByRole('button', { name: 'Retry cloud save', exact: true }).click()
    await page.assertText(status, 'Saved')
    const list = await ctx.visit(library)
    await list.assertElementsCount(list.getByRole('article'), 1)
    await list.assertVisible(list.getByText('Private draft', { exact: true }))
    await list.getByRole('article').getByRole('heading').getByRole('link').click()
    await list.assertUrl(page.url())
    await list.assertVisible(list.getByText('1 of 8 pages', { exact: true }))
  })

  test('changing only the text height creates a private Remix', async ({
    browserContext,
    visit,
    route,
  }) => {
    useFakeDisk()
    const { publication } = await setupPublishedZine({ allowDownloadFanzine: true })
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('published_zines.show', { publicId: publication.publicId }))
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.getByTestId('reader-remix-btn').click()
    await page.assertVisible(page.getByText('Save to cloud on first edit', { exact: true }))
    await page.getByTestId('active-page').click({ position: { x: 70, y: 40 } })
    await page.getByRole('button', { name: 'Exact measurements', exact: false }).click()
    const height = page.getByRole('spinbutton', { name: 'Height', exact: false })
    await height.fill('50')
    await height.press('Tab')
    await page.assertInputValue(height, '50')
    await page.assertPathMatches(/^\/en\/zines\/\d+\/edit$/)
    await page.reload()
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    await page.getByTestId('active-page').click({ position: { x: 70, y: 40 } })
    await page.getByRole('button', { name: 'Exact measurements', exact: false }).click()
    await page.assertInputValue(height, '50')
  })

  test('changing language before the first edit keeps the file-only choice', async ({
    browserContext,
    visit,
    route,
    assert,
  }) => {
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByRole('button', { name: 'Work in a file only', exact: true }).click()
    const writes = recordProjectWrites(page)
    await page.getByRole('button', { name: 'Language: English', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Français', exact: true }).click()
    await page.assertPath(route('localized.editor', { locale: 'fr' }))
    await page.clock.install()
    await page.getByTestId('editor-title-input').fill('Reste ici')
    await page.clock.fastForward('01:00')
    await page.assertVisible(page.getByTestId('local-save-status'))
    await page.assertText(page.getByTestId('local-save-status'), 'Uniquement dans cet onglet')
    assert.isEmpty(writes)
  })

  test('Undo after New retries the original creation when its response was lost', async (ctx) => {
    useFakeDisk()
    await ctx.browserContext.loginAs(await UserFactory.create())
    const page = await ctx.visit(ctx.route('localized.editor', { locale: 'en' }))
    const title = page.getByTestId('editor-title-input')
    await loseNextCreationResponse(page)
    await title.fill('Unconfirmed')
    await page.assertVisible(page.getByText('Save failed', { exact: true }))
    await title.fill('Updated')
    await page.getByTestId('editor-file-menu').click()
    await page.getByRole('menuitem', { name: 'New fanzine', exact: true }).click()
    await page.getByRole('button', { name: 'Discard and start over', exact: true }).click()
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await page.assertInputValue(title, 'Updated')
    const retry = page.getByRole('button', { name: 'Retry cloud save', exact: true })
    await page.assertVisible(retry)
    await retry.click()
    await page.assertVisible(page.getByText('Saved', { exact: true }))
    const list = await ctx.visit(ctx.route('localized.zines.index', { locale: 'en' }))
    await list.assertElementsCount(list.getByRole('article'), 1)
    await list.assertVisible(list.getByRole('heading', { name: 'Updated', exact: true }))
  })

  test('the first autosave waits for the text being typed instead of uploading the placeholder', async ({
    browserContext,
    visit,
    route,
    assert,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const writes = recordProjectWrites(page)
    await page.clock.install()
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    const text = page.getByLabel('Edit the zine text', { exact: true })
    await text.fill('Cover in progress')
    await page.clock.fastForward('01:00')
    await page.assertVisible(page.getByText('Only in this tab', { exact: true }))
    assert.isEmpty(writes)
    await text.press('Control+Enter')
    await page.assertPathMatches(/^\/en\/zines\/\d+\/edit$/)
    await page.reload()
    const file = await saveFile(page)
    assert.equal(
      inspectFanzineArchive(await file.path()).document.pages[0].elements[0].text,
      'Cover in progress'
    )
  })

  test('a template keeps the file-only choice until an explicit cloud save', async ({
    browserContext,
    visit,
    route,
    assert,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const writes = recordProjectWrites(page)
    await page.clock.install()
    await page.getByRole('button', { name: 'Work in a file only', exact: true }).click()
    await page.getByRole('button', { name: 'Use a template', exact: true }).click()
    await page.getByRole('button', { name: 'Start with Photo zine', exact: true }).click()
    const title = page.getByTestId('editor-title-input')
    await title.fill('File first')
    await page.clock.fastForward('01:00')
    await page.assertVisible(page.getByText('Only in this tab', { exact: true }))
    assert.isEmpty(writes)
    await title.press('Control+s')
    await page.getByRole('menuitem', { name: 'Save to cloud', exact: true }).click()
    await page.assertPathMatches(/^\/en\/zines\/\d+\/edit$/)
    await page.reload()
    await page.assertInputValue(title, 'File first')
    await page.assertVisible(page.getByText('8 of 8 pages', { exact: true }))
  })
})
