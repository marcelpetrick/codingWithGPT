import { downloadByShortcut, saveToCloud } from '#tests/helpers/save_menu'
import { test, timeTravel } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import limiter from '@adonisjs/limiter/services/main'
import { useFakeDisk } from '#tests/helpers/drive'
import { UserFactory } from '#database/factories/user_factory'
import { useFakeGoogleOAuth } from '#tests/helpers/fake_google_oauth'
import {
  seedLegacyHandoff,
  seedBrowserDraft,
  recoverBrowserDraft,
  watchEditorStorage,
} from '#tests/helpers/local_drafts'
import {
  createMinimalFanzineArchiveBytes,
  inspectFanzineArchive,
} from '#tests/helpers/fanzine_inspect'
import { readAsGuest, setupPublishedPhoto, saveOwnerRemix } from '#tests/helpers/publication'
import { setupPublishedZine } from '#tests/helpers/zine_fixtures'

test.group('Reader Remix', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(async ({ context }) => {
    await context.browserContext.initiateSession({ domain: process.env.HOST })
    await context.browserContext.route('**/sw.js*', (request) => request.abort())
    return () => limiter.clear(['memory'])
  })

  test('a guest can edit a Remix when browser storage is unavailable', async ({
    browserContext,
    visit,
    route,
  }) => {
    const { publication } = await setupPublishedZine({ allowDownloadFanzine: true })
    await browserContext.addInitScript(() => {
      Object.defineProperty(globalThis, 'indexedDB', { value: undefined })
    })
    const page = await visit(route('published_zines.show', { publicId: publication.publicId }))
    await page.assertVisible(page.getByTestId('reader-page-front-cover'))
    await page.getByRole('button', { name: 'Remix', exact: true }).click()
    await page.assertPath(route('localized.editor', { locale: 'en' }))
    const title = page.getByLabel('Fanzine title', { exact: true })
    await page.assertInputValue(title, publication.title)
    await page.assertNotExists(page.getByTestId('cloud-save-status'))
    await title.fill('My new edition')
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
  })

  test('an app update during Remix offers a way to reopen a permitted download', async ({
    visit,
    route,
  }) => {
    const { publication } = await setupPublishedZine({ allowDownloadFanzine: true })
    const page = await visit(route('published_zines.show', { publicId: publication.publicId }))
    await page.assertVisible(page.getByTestId('reader-page-front-cover'))
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 15000 }),
      page.getByRole('button', { name: 'Download .fanzine', exact: true }).click(),
    ])
    // Send an older asset version so Inertia requires a full document navigation.
    await page.route(
      (url) => url.pathname === route('localized.editor', { locale: 'en' }),
      (request) =>
        request.continue({
          headers: { ...request.request().headers(), 'X-Inertia-Version': 'previous-release' },
        }),
      { times: 1 }
    )
    await page.getByRole('button', { name: 'Remix', exact: true }).click()
    await page.assertPath(route('localized.editor', { locale: 'en' }))
    const recovery = page.getByRole('alert').filter({ hasText: 'Remix' })
    await page.assertVisible(recovery)
    await page.assertTextContains(recovery, 'Download .fanzine')
    const [picker] = await Promise.all([
      page.waitForEvent('filechooser'),
      recovery.getByRole('button', { name: 'Open .fanzine…', exact: true }).click(),
    ])
    await picker.setFiles(await download.path())
    await page.assertInputValue(page.getByTestId('editor-title-input'), publication.title)
  })

  test('a reader keeps the original photo in a Remix after unpublishing', async ({
    visit,
    route,
    assert,
  }) => {
    const { owner, id, hash, publicId } = await setupPublishedPhoto()
    const page = await visit(route('published_zines.show', { publicId }))
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: 'Print & more', exact: true }).click()
    await page.getByRole('button', { name: 'Remix', exact: true }).click()
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    const withdrawn = await owner.unpublish(id)
    assert.isTrue(withdrawn.ok)
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 15000 }),
      downloadByShortcut(page),
    ])
    const archive = inspectFanzineArchive(await download.path())
    assert.deepEqual(archive.assetPaths, [`assets/${hash}.png`])
    assert.isTrue(archive.allHashesValid)
    assert.equal(archive.document.pages[0].elements[0].text, 'Hello Zine')
  })

  test('a saved owner Remix reopens as a private cloud fanzine', async (ctx) => {
    const { page } = await saveOwnerRemix(ctx)
    await page.reload()
    await page.assertInputValue(page.getByTestId('editor-title-input'), 'New edition')
    await page.assertVisible(page.getByText('2 of 8 pages', { exact: true }))
    await page.getByTestId('editor-share-btn').click()
    await page.assertVisible(page.getByRole('button', { name: 'Publish link', exact: true }))
  })

  test('saving a Remix preserves the original cloud fanzine’s private edits', async (ctx) => {
    const { original } = await saveOwnerRemix(ctx)
    const source = await ctx.visit(original)
    await source.assertInputValue(source.getByTestId('editor-title-input'), 'Private revisions')
    await source.assertVisible(source.getByText('1 of 8 pages', { exact: true }))
  })

  test('saving a Remix leaves the published version and its permissions unchanged', async (ctx) => {
    const { reader, publication } = await saveOwnerRemix(ctx)
    const published = await readAsGuest(reader)
    ctx.assert.equal(published.title, publication.title)
    ctx.assert.isTrue(published.allowDownloadFanzine)
    ctx.assert.deepEqual(published.document, publication.document)
  })

  test('a legacy Remix opens only in the initiating tab, once', async ({ visit, route }) => {
    const page = await visit(route('localized.home', { locale: 'en' }))
    const bytes = createMinimalFanzineArchiveBytes({
      title: 'Earlier edition',
      coverText: 'Issue 1',
    })
    await seedLegacyHandoff(page, { intent: 'remix', bytes })
    const other = await visit(route('localized.editor', { locale: 'en' }))
    await other.assertInputValue(other.getByTestId('editor-title-input'), '')
    await page.getByRole('link', { name: 'Make my zine', exact: true }).click()
    await page.assertInputValue(page.getByTestId('editor-title-input'), 'Earlier edition')
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    page.once('dialog', (dialog) => dialog.accept())
    await page.reload()
    await page.assertInputValue(page.getByTestId('editor-title-input'), '')
  })

  test('an unverified legacy owner Remix requires returning to the reader', async ({
    browserContext,
    visit,
    route,
  }) => {
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.home', { locale: 'en' }))
    const bytes = createMinimalFanzineArchiveBytes({
      title: 'Private preview',
      coverText: 'Issue 2',
    })
    // The old reader never recorded which account could view the private preview.
    await seedLegacyHandoff(page, { intent: 'owner_remix', bytes })
    await page.getByRole('link', { name: 'Make my zine', exact: true }).click()
    await page.assertVisible(page.getByText('Remix couldn’t open', { exact: true }))
    await page.assertInputValue(page.getByTestId('editor-title-input'), '')
  })

  test('a Remix never merges with a guest draft or replays on reload', async ({ visit, route }) => {
    const { publication } = await setupPublishedZine({ allowDownloadFanzine: true })
    const editor = await visit(route('localized.editor', { locale: 'en' }))
    await seedBrowserDraft(editor)
    await editor.close()
    const page = await visit(route('published_zines.show', { publicId: publication.publicId }))
    await page.assertVisible(page.getByTestId('reader-page-front-cover'))
    await page.getByRole('button', { name: 'Remix', exact: true }).click()
    const title = page.getByTestId('editor-title-input')
    await page.assertInputValue(title, publication.title)
    await page.assertDisabled(page.getByRole('button', { name: 'Undo', exact: true }))
    await title.fill('Edited copy')
    page.once('dialog', (dialog) => dialog.accept())
    await page.reload()
    await page.assertInputValue(title, '')
    await recoverBrowserDraft(page)
  })

  test('a Remix stays out of IndexedDB after browser recovery ends', async ({
    browserContext,
    visit,
    route,
    assert,
  }) => {
    timeTravel('31 days')
    const { publication } = await setupPublishedZine({ allowDownloadFanzine: true })
    const databases = await watchEditorStorage(browserContext)
    const page = await visit(route('published_zines.show', { publicId: publication.publicId }))
    await page.assertVisible(page.getByTestId('reader-page-front-cover'))
    await page.getByRole('button', { name: 'Remix', exact: true }).click()
    await page.assertInputValue(page.getByTestId('editor-title-input'), publication.title)
    page.once('dialog', (dialog) => dialog.accept())
    await page.reload()
    await page.assertInputValue(page.getByTestId('editor-title-input'), '')
    assert.isEmpty(databases)
  })

  test('a Remix leaves a failed Google save available for manual retry', async ({
    visit,
    route,
  }) => {
    useFakeDisk()
    useFakeGoogleOAuth()
    const { publication } = await setupPublishedZine({ allowDownloadFanzine: true })
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByTestId('editor-title-input').fill('Unfinished save')
    await page.route('**/zines', (request) => request.fulfill({ status: 500, json: {} }), {
      times: 1,
    })
    await saveToCloud(page, 'Sign in to save to cloud')
    await page.assertText(page.getByTestId('cloud-save-status'), 'Save failed')
    page.once('dialog', (dialog) => dialog.accept())
    // flow-allow testing.md: a full navigation in this tab preserves its Google recovery key.
    await page.goto(route('published_zines.show', { publicId: publication.publicId }))
    await page.assertVisible(page.getByTestId('reader-page-front-cover'))
    await page.getByRole('button', { name: 'Remix', exact: true }).click()
    await page.assertInputValue(page.getByTestId('editor-title-input'), publication.title)
    page.once('dialog', (dialog) => dialog.accept())
    await page.reload()
    await page.assertInputValue(page.getByTestId('editor-title-input'), 'Unfinished save')
    await page.assertVisible(page.getByRole('button', { name: 'Retry cloud save', exact: true }))
  })

  test('a failed navigation offers the reader a download', async ({ visit, route, assert }) => {
    const { publication } = await setupPublishedZine({ allowDownloadFanzine: true })
    const page = await visit(route('published_zines.show', { publicId: publication.publicId }))
    await page.assertVisible(page.getByTestId('reader-page-front-cover'))
    await page.route(
      (url) => url.pathname === route('localized.editor', { locale: 'en' }),
      (request) => request.abort('connectionfailed'),
      { times: 1 }
    )
    await page.getByRole('button', { name: 'Remix', exact: true }).click()
    const alert = page.getByRole('alert')
    await page.assertVisible(alert)
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 15000 }),
      alert.getByRole('button', { name: 'Download .fanzine', exact: true }).click(),
    ])
    assert.equal(inspectFanzineArchive(await download.path()).manifest.title, publication.title)
  })

  test('the editor rejects a Remix after {change}')
    .with([{ change: 'logout' }, { change: 'an account switch' }])
    .run(async ({ browserContext, visit, route, assert }, { change }) => {
      const { publication, author } = await setupPublishedZine({ allowDownloadFanzine: true })
      await browserContext.loginAs(author)
      const page = await visit(route('published_zines.show', { publicId: publication.publicId }))
      await page.assertVisible(page.getByTestId('reader-page-front-cover'))
      await page.assertVisible(page.getByRole('link', { name: 'Edit', exact: true }))
      await browserContext.clearCookies()
      if (change === 'an account switch') {
        useFakeGoogleOAuth()
        // The callback changes the account on the server while the reader is still open.
        await browserContext.request.get(route('social_auth.callback', { provider: 'google' }), {
          maxRedirects: 0,
        })
        const session = await browserContext.request.get(route('sessions.show'))
        const { userId } = await session.json()
        assert.isNumber(userId)
        assert.notEqual(userId, author.id)
      }
      await page.getByRole('button', { name: 'Remix', exact: true }).click()
      await page.assertVisible(page.getByText('Remix couldn’t open', { exact: true }))
      await page.assertInputValue(page.getByTestId('editor-title-input'), '')
    })

  test('leaving the reader cancels a Remix that is still fetching images', async ({
    visit,
    route,
  }) => {
    const { publicId, hash } = await setupPublishedPhoto()
    const page = await visit(route('published_zines.show', { publicId }))
    await page.assertVisible(page.getByTestId('reader-page-front-cover'))
    const image = route('published_zine_assets.show', { publicId, sha256: hash })
    const home = route('localized.home', { locale: 'en' })
    const release = Promise.withResolvers<void>()
    await page.route(image, async (request) => {
      if (request.request().resourceType() === 'fetch') await release.promise
      await request.continue()
    })
    await page.route(home, async (request) => {
      await release.promise
      await request.continue()
    })
    const remix = page.getByRole('button', { name: 'Remix', exact: true })
    try {
      await Promise.all([
        page.waitForRequest((req) => req.resourceType() === 'fetch' && req.url().endsWith(image), {
          timeout: 10000,
        }),
        remix.click(),
      ])
      await page.getByTestId('reader-header-brand').click()
      await page.assertNotDisabled(remix)
    } finally {
      release.resolve()
    }
    await page.assertPath(home)
  })

  test('a missing editor script leaves the permitted download on the reader', async ({
    visit,
    route,
  }) => {
    const { publication } = await setupPublishedZine({ allowDownloadFanzine: true })
    const reader = route('published_zines.show', { publicId: publication.publicId })
    const page = await visit(reader)
    await page.assertVisible(page.getByTestId('reader-page-front-cover'))
    await page.route('**/zine_editor.vue*', (request) => request.abort('connectionfailed'))
    await page.getByRole('button', { name: 'Remix', exact: true }).click()
    await page.assertVisible(
      page.getByRole('alert').getByRole('button', { name: 'Download .fanzine', exact: true })
    )
    await page.assertPath(reader)
  })

  test('an unreadable legacy Remix offers recovery only once', async ({ visit, route }) => {
    const page = await visit(route('localized.home', { locale: 'en' }))
    await seedLegacyHandoff(page, { intent: 'remix', bytes: [0, 1, 2] })
    await page.getByRole('link', { name: 'Make my zine', exact: true }).click()
    await page.assertVisible(page.getByText('Remix couldn’t open', { exact: true }))
    await page.reload()
    await page.assertInputValue(page.getByTestId('editor-title-input'), '')
    await page.assertNotExists(page.getByText('Remix couldn’t open', { exact: true }))
  })

  test('a missing original image keeps the reader open for retry', async ({ visit, route }) => {
    const { publicId, hash } = await setupPublishedPhoto()
    const page = await visit(route('published_zines.show', { publicId }))
    await page.assertVisible(page.getByTestId('reader-page-front-cover'))
    const image = route('published_zine_assets.show', { publicId, sha256: hash })
    await page.route(image, (request) => request.abort())
    const remix = page.getByRole('button', { name: 'Remix', exact: true })
    await remix.click()
    await page.assertVisible(page.getByText('Could not prepare remix', { exact: true }))
    await page.unroute(image)
    await remix.click()
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
  })
})
