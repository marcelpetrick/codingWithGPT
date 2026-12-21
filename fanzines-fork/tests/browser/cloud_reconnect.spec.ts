import { saveToCloud } from '#tests/helpers/save_menu'
import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import limiter from '@adonisjs/limiter/services/main'
import { UserFactory } from '#database/factories/user_factory'
import { useFakeDisk } from '#tests/helpers/drive'
import { grantProLifetime } from '#tests/helpers/entitlement_fixtures'
import {
  openSavedDraft,
  openFailedDraft,
  dropCommittedUpdateResponse,
} from '#tests/helpers/cloud_editor'
import { createDraftZineForUser } from '#tests/helpers/zine_fixtures'
import { useFakeGoogleOAuth } from '#tests/helpers/fake_google_oauth'
import { waitForAppServiceWorker } from '#tests/helpers/pwa'
import {
  createMinimalFanzineArchiveBytes,
  inspectFanzineArchive,
} from '#tests/helpers/fanzine_inspect'
import { library } from '#tests/helpers/image_quota'

test.group('Cloud fanzine reconnect', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  // WebKit rejects the default cookie domain when it includes the test server port.
  group.each.setup(async ({ context }) => {
    // Keep requests in the browser so network interruptions reach the editor.
    await context.browserContext.route('**/sw.js*', (request) => request.abort())
    await context.browserContext.initiateSession({ domain: process.env.HOST })
  })
  group.each.teardown(() => limiter.clear(['memory']))

  test('resumes with the latest edits even if the interrupted request never finishes', async (ctx) => {
    const { page, title, status } = await openSavedDraft(ctx)
    const release = Promise.withResolvers<void>()
    const started = page.waitForRequest((request) => request.method() === 'PATCH')
    await page.route(
      '**/zines/*',
      async (request) => {
        await release.promise
        await request.abort().catch(() => {})
      },
      { times: 1 }
    )
    try {
      await title.fill('First edit')
      await title.press('Control+s')
      await started
      await ctx.browserContext.setOffline(true)
      await page.assertText(status, 'Offline · Changes only in this tab')
      await title.fill('Later edit')
      await ctx.browserContext.setOffline(false)
      await page.assertText(status, 'Saved')
      await page.reload()
      await page.assertInputValue(title, 'Later edit')
    } finally {
      release.resolve()
    }
  })

  test('an offline guest edit stays separate when another tab signs in', async (ctx) => {
    useFakeGoogleOAuth()
    const page = await ctx.visit(ctx.route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const title = page.getByTestId('editor-title-input')
    await page.assertInputValue(title, '')
    await ctx.browserContext.setOffline(true)
    await title.fill('Only in the guest tab')
    await ctx.browserContext.setOffline(false)
    const login = await ctx.visit(ctx.route('localized.sessions.create', { locale: 'en' }))
    await login.getByRole('button', { name: 'Continue with Google', exact: true }).click()
    await login.assertVisible(login.getByRole('button', { name: 'Account', exact: true }))
    await ctx.browserContext.setOffline(true)
    await page.assertVisible(page.getByText("You're offline", { exact: true }))
    await ctx.browserContext.setOffline(false)
    await page.assertNotVisible(page.getByText("You're offline", { exact: true }))
    await page.assertInputValue(title, 'Only in the guest tab')
    const list = await ctx.visit(ctx.route('localized.zines.index', { locale: 'en' }))
    await list.assertVisible(
      list.getByRole('heading', { name: 'No saved fanzines yet', exact: true })
    )
  })

  test('hides a private editor restored across documents after its session ends', async (ctx) => {
    const { page, title } = await openSavedDraft(ctx)
    // flow-allow testing.md: visit creates a new tab. Exercise a full document navigation in this tab for the browser page cache.
    await page.goto(ctx.route('localized.home', { locale: 'en' }))
    await page.assertVisible(page.getByRole('button', { name: 'Account', exact: true }))
    await ctx.browserContext.clearCookies()
    await page.goBack()
    // Browsers can restore the masked document or request a fresh login page.
    await page.assertVisible(
      page
        .getByRole('heading', { name: 'Private tab locked', exact: true })
        .or(page.getByRole('button', { name: 'Continue with Google', exact: true }))
    )
    await page.assertNotVisible(title)
  })

  test('lets the owner save a separate copy after the original disappears during an outage', async (ctx) => {
    useFakeDisk()
    const { page, title, status } = await openSavedDraft(ctx)
    const list = await ctx.visit(ctx.route('localized.zines.index', { locale: 'en' }))
    const card = list.getByRole('article').filter({ hasText: 'Saved draft' })
    await card.getByRole('button', { name: 'More options', exact: true }).click()
    await list.getByRole('menuitem', { name: 'Delete', exact: true }).click()
    await list.getByRole('button', { name: 'Delete fanzine', exact: true }).click()
    await list.assertVisible(
      list.getByRole('heading', { name: 'No saved fanzines yet', exact: true })
    )
    await ctx.browserContext.setOffline(true)
    await title.fill('Recovered pages')
    await ctx.browserContext.setOffline(false)
    await page.assertText(status, 'Save failed')
    await page.getByTestId('editor-file-menu').click()
    await page.getByRole('menuitem', { name: 'Save as new copy', exact: true }).click()
    await page.assertText(status, 'Saved')
    await list.reload()
    await list.assertVisible(list.getByRole('heading', { name: 'Recovered pages', exact: true }))
  })

  test('does not reopen the private library offline after cleaning a checkout return URL', async (ctx) => {
    const owner = await UserFactory.create()
    await grantProLifetime(owner)
    await createDraftZineForUser(owner, 'After checkout')
    await ctx.browserContext.loginAs(owner)
    const list = ctx.route('localized.zines.index', { locale: 'en' })
    const page = await ctx.visit(`${list}?checkout=success`)
    await page.waitForURL((url) => url.pathname === list && !url.search)
    await page.getByRole('link', { name: 'Fanzines home', exact: true }).click()
    await page.assertPath(ctx.route('localized.home', { locale: 'en' }))
    await ctx.browserContext.setOffline(true)
    await page.goBack()
    await page.assertVisible(
      page.getByText("This page isn't available offline yet.", { exact: true })
    )
    await page.assertNotVisible(page.getByRole('heading', { name: 'After checkout', exact: true }))
  })

  test('keeps offline changes in this tab and saves them on return', async (ctx) => {
    const { page, title, status } = await openSavedDraft(ctx)
    await ctx.browserContext.setOffline(true)
    await title.fill('Edited offline')
    await page.assertText(status, 'Offline · Changes only in this tab')
    await page.getByRole('button', { name: 'Retry', exact: true }).click()
    await page.assertVisible(page.getByRole('button', { name: 'Download .fanzine', exact: true }))
    await ctx.browserContext.setOffline(false)
    await page.assertText(status, 'Saved')
    await page.reload()
    await page.assertInputValue(title, 'Edited offline')
  })

  test('protects Undo if the interrupted update reaches the server after Retry', async (ctx) => {
    const { page, status } = await openSavedDraft(ctx)
    const delayed = page.waitForRequest((request) => request.method() === 'PATCH')
    await page.route('**/zines/*', (request) => request.abort('connectionclosed'), { times: 1 })
    await page.getByTestId('page-tile-p1').click()
    await page.getByRole('button', { name: 'Shape', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Circle', exact: true }).click()
    await page.assertVisible(page.getByText('2 of 8 pages', { exact: true }))
    await page.keyboard.press('Control+s')
    await page.assertText(status, 'Save failed')
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    await page.getByRole('button', { name: 'Retry cloud save', exact: true }).click()
    await page.assertText(status, 'Saved')

    // Deliver the original request only after the editor has confirmed Undo.
    const late = await ctx.browserContext.request.fetch(await delayed)
    ctx.assert.equal(late.status(), 409)
    await page.reload()
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
  })

  test('saves Undo against a committed update whose response was lost', async (ctx) => {
    useFakeDisk()
    const { page, status, editorPath } = await openSavedDraft(ctx)
    await dropCommittedUpdateResponse(page)
    await page.getByTestId('page-tile-p1').click()
    await page
      .getByTestId('image-file-input')
      .setInputFiles(app.makePath('tests/fixtures/blue-600x300.png'))
    await page.assertVisible(page.getByText('2 of 8 pages', { exact: true }))
    await page.keyboard.press('Control+s')
    await page.assertText(status, 'Save failed')
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    await page.assertText(status, 'Save failed')
    const committed = await ctx.visit(editorPath)
    await committed.assertVisible(committed.getByText('2 of 8 pages', { exact: true }))

    await page.getByRole('button', { name: 'Retry cloud save', exact: true }).click()
    await page.assertText(status, 'Saved')
    await page.reload()
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
  })

  test('requires an online visit for private Back and Forward entries', async (ctx) => {
    const { page, editorPath, title } = await openSavedDraft(ctx)
    const home = ctx.route('localized.home', { locale: 'en' })
    await page.getByRole('link', { name: 'Fanzines home', exact: true }).click()
    await page.assertPath(home)
    await ctx.browserContext.setOffline(true)
    await page.goBack()
    await page.assertVisible(
      page.getByText("This page isn't available offline yet.", { exact: true })
    )
    await page.assertPath(home)
    await page.assertNotVisible(title)
    await ctx.browserContext.setOffline(false)
    await page.goBack()
    await page.assertInputValue(title, 'Saved draft')
    await ctx.browserContext.setOffline(true)
    await page.goBack()
    await page.assertPath(editorPath)
    await page.assertNotVisible(page.getByRole('heading', { name: 'Saved draft', exact: true }))
    await ctx.browserContext.setOffline(false)
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    await page.goBack()
    await page.assertPath(ctx.route('localized.zines.index', { locale: 'en' }))
    await page.assertVisible(page.getByRole('heading', { name: 'Saved draft', exact: true }))
    await ctx.browserContext.setOffline(true)
    await page.goForward()
    await page.assertPath(ctx.route('localized.zines.index', { locale: 'en' }))
    await page.assertNotVisible(title)
    await ctx.browserContext.setOffline(false)
    await page.goForward()
    await page.assertPath(editorPath)
    await page.assertInputValue(title, 'Saved draft')
  })

  test('locks the open editor and library after logout elsewhere and keeps them locked for another account', async (ctx) => {
    // Logout must reach the other tabs even when a service worker controls the redirect.
    await ctx.browserContext.unroute('**/sw.js*')
    useFakeGoogleOAuth()
    const { page, title } = await openSavedDraft(ctx)
    const libraryPath = ctx.route('localized.zines.index', { locale: 'en' })
    const privateList = await ctx.visit(libraryPath)
    const other = await ctx.visit(ctx.route('localized.home', { locale: 'en' }))
    await waitForAppServiceWorker(other)
    await title.fill('Still private')
    await other.getByRole('button', { name: 'Account', exact: true }).click()
    await other.getByRole('menuitem', { name: 'Log out', exact: true }).click()
    await other.assertVisible(other.getByRole('link', { name: 'Log in', exact: true }))
    await page.assertVisible(page.getByText('Private tab locked', { exact: true }))
    await page.assertNotVisible(title)
    await privateList.assertVisible(privateList.getByText('Private tab locked', { exact: true }))
    await privateList.assertNotVisible(
      privateList.getByRole('heading', { name: 'Saved draft', exact: true })
    )
    await other.getByRole('link', { name: 'Log in', exact: true }).click()
    await other.getByRole('button', { name: 'Continue with Google', exact: true }).click()
    await other.assertVisible(other.getByRole('button', { name: 'Account', exact: true }))
    const retry = page.getByRole('button', { name: 'Retry', exact: true })
    await Promise.all([
      page.waitForResponse(
        (response) => new URL(response.url()).pathname === ctx.route('sessions.show')
      ),
      retry.click(),
    ])
    await page.assertNotDisabled(retry)
    await page.assertVisible(page.getByText('Private tab locked', { exact: true }))
    await page.assertNotVisible(title)
    const newList = await ctx.visit(libraryPath)
    await newList.assertVisible(newList.getByRole('heading', { name: 'My fanzines', exact: true }))
    await newList.assertNotVisible(newList.getByText('Still private', { exact: true }))
    await newList.assertNotVisible(newList.getByText('Saved draft', { exact: true }))
  })

  test('offers login when the session expires before saving a recovery copy', async (ctx) => {
    const { page, title, status } = await openFailedDraft(ctx)
    await ctx.browserContext.clearCookies()
    await page.getByTestId('editor-file-menu').click()
    await page.getByRole('menuitem', { name: 'Save as new copy', exact: true }).click()
    await page.assertText(status, 'Session expired · Changes only in this tab')
    await page.assertVisible(page.getByRole('link', { name: 'Log in', exact: true }))
    await page.assertInputValue(title, 'Keep this title')
  })

  test('preserves pending work through an expired session until the same owner signs back in', async (ctx) => {
    const author = await UserFactory.create()
    const social = useFakeGoogleOAuth({ user: { email: author.email! } })
    await author.linkSocialIdentity('google', social)
    const draft = await createDraftZineForUser(author, 'Before expiry')
    await ctx.browserContext.loginAs(author)
    const page = await ctx.visit(ctx.route('localized.zines.edit', { locale: 'en', id: draft.id }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const title = page.getByTestId('editor-title-input')
    await page.assertInputValue(title, 'Before expiry')
    await ctx.browserContext.setOffline(true)
    await title.fill('Recovered after expiry')
    await ctx.browserContext.clearCookies()
    await ctx.browserContext.setOffline(false)
    const status = page.getByTestId('cloud-save-status')
    await page.assertText(status, 'Session expired · Changes only in this tab')
    await page.assertInputValue(title, 'Recovered after expiry')
    const login = await ctx.visit(ctx.route('localized.sessions.create', { locale: 'en' }))
    await login.getByRole('button', { name: 'Continue with Google', exact: true }).click()
    await login.assertVisible(login.getByRole('button', { name: 'Account', exact: true }))
    await page.assertText(status, 'Saved')
    await page.reload()
    await page.assertInputValue(title, 'Recovered after expiry')
  })

  test('explains unavailable originals without losing edits when downloading offline', async (ctx) => {
    useFakeDisk()
    const owner = await library()
    const { id } = await owner.createImageDraft()
    await ctx.browserContext.loginAs(owner.user)
    await ctx.browserContext.route('**/zines/*/assets/*', (request) => request.abort())
    const page = await ctx.visit(ctx.route('localized.zines.edit', { locale: 'en', id }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const title = page.getByTestId('editor-title-input')
    await page.assertInputValue(title, 'Test Zine')
    await ctx.browserContext.setOffline(true)
    await title.fill('Still editable')
    await page.getByRole('button', { name: 'Download .fanzine', exact: true }).click()
    await page.assertVisible(
      page.getByText(
        'Some original images may be unavailable. Reconnect and try downloading again.',
        { exact: true }
      )
    )
    await page.assertInputValue(title, 'Still editable')
    await ctx.browserContext.setOffline(false)
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    await page.reload()
    await page.assertInputValue(title, 'Still editable')
  })

  test('keeps loaded originals for an offline download after deleting and undoing a photo', async (ctx) => {
    useFakeDisk()
    const { page, title, status } = await openSavedDraft(ctx)
    await page.getByTestId('page-tile-p1').click()
    await page
      .getByTestId('image-file-input')
      .setInputFiles(app.makePath('tests/fixtures/blue-600x300.png'))
    await page.assertVisible(page.getByText('2 of 8 pages', { exact: true }))
    await title.press('Control+s')
    await page.assertText(status, 'Saved')
    const photo = page.waitForResponse('**/zines/*/assets/*')
    await page.reload()
    await page.getByTestId('page-tile-p1').click()
    const response = await photo
    await response.finished()
    await ctx.browserContext.setOffline(true)
    await page.getByTestId('active-page').click()
    await page.keyboard.press('Delete')
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await page.assertVisible(page.getByText('2 of 8 pages', { exact: true }))
    await page.setViewportSize({ width: 390, height: 844 })
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 5000 }),
      page.getByRole('button', { name: 'Download .fanzine', exact: true }).click(),
    ])
    const archive = inspectFanzineArchive(await download.path())
    ctx.assert.lengthOf(archive.assetPaths, 1)
    ctx.assert.isTrue(archive.allHashesValid)
  })

  test('opening a file offline cannot resume autosave into the former cloud fanzine', async (ctx) => {
    const { page, editorPath, title } = await openSavedDraft(ctx)
    await ctx.browserContext.setOffline(true)
    await page.getByTestId('fanzine-file-input').setInputFiles({
      name: 'independent.fanzine',
      mimeType: 'application/vnd.fanzines+zip',
      buffer: Buffer.from(
        createMinimalFanzineArchiveBytes({ title: 'Separate file', coverText: 'Unlinked' })
      ),
    })
    await page.getByRole('button', { name: 'Open in this tab', exact: true }).click()
    await page.assertInputValue(title, 'Separate file')
    await page.assertNotVisible(
      page.getByRole('status').getByRole('button', { name: 'Undo', exact: true })
    )
    await ctx.browserContext.setOffline(false)
    await page.assertPath(ctx.route('localized.editor', { locale: 'en' }))
    await page.assertNotExists(page.getByTestId('cloud-save-status'))
    const original = await ctx.visit(editorPath)
    await original.assertInputValue(original.getByTestId('editor-title-input'), 'Saved draft')
  })

  test('keeps both versions when a second tab edits after a lost response', async (ctx) => {
    useFakeDisk()
    const { page, editorPath, title, status } = await openSavedDraft(ctx)
    await dropCommittedUpdateResponse(page)
    await title.fill('Initial update')
    await title.press('Control+s')
    await page.assertText(status, 'Save failed')

    const second = await ctx.visit(editorPath)
    await second.setViewportSize({ width: 1440, height: 900 })
    const otherTitle = second.getByTestId('editor-title-input')
    await second.assertInputValue(otherTitle, 'Initial update')
    await otherTitle.fill('From the second tab')
    await otherTitle.press('Control+s')
    await second.assertText(second.getByTestId('cloud-save-status'), 'Saved')
    await ctx.browserContext.setOffline(true)
    await title.fill('My offline copy')
    await ctx.browserContext.setOffline(false)
    await page.assertText(status, 'Conflict')
    await page.getByRole('button', { name: 'Save my edits as a copy', exact: true }).click()
    await page.assertText(status, 'Saved')
    await page.reload()
    await page.assertInputValue(title, 'My offline copy')
    await second.reload()
    await second.assertInputValue(otherTitle, 'From the second tab')
  })

  test('keeps the confirmed update in the cloud after a lost response during sign-in', async (ctx) => {
    useFakeGoogleOAuth()
    const editor = ctx.route('localized.editor', { locale: 'en' })
    const page = await ctx.visit(editor)
    const title = page.getByLabel('Fanzine title', { exact: true })
    await title.fill('Guest edition')
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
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
      await Promise.all([
        page.waitForRequest('**/zines'),
        saveToCloud(page, 'Sign in to save to cloud'),
      ])
      await dropCommittedUpdateResponse(page)
      await title.fill('Edited during sign-in')
    } finally {
      release.resolve()
    }
    const status = page.getByTestId('cloud-save-status')
    await page.assertText(status, 'Save failed')
    await page.getByRole('button', { name: 'Retry cloud save', exact: true }).click()
    await page.assertText(status, 'Saved')
    await page.reload()
    await page.assertInputValue(title, 'Edited during sign-in')
    await ctx.browserContext.clearCookies()
    const guest = await ctx.visit(editor)
    await guest.assertInputValue(guest.getByLabel('Fanzine title', { exact: true }), '')
  })

  test('confirms a matching update without advancing the cloud version again', async (ctx) => {
    const { page, title, status, id } = await openSavedDraft(ctx)
    await dropCommittedUpdateResponse(page)
    await title.fill('Already saved')
    await title.press('Control+s')
    await page.assertText(status, 'Save failed')
    await page.getByRole('button', { name: 'Retry cloud save', exact: true }).click()
    await page.assertText(status, 'Saved')
    const verified = await ctx.browserContext.request.get(ctx.route('zines.show', { id }))
    const { data } = await verified.json()
    ctx.assert.equal(data.version, 2)
    ctx.assert.equal(data.document.metadata.title, 'Already saved')
  })
})
