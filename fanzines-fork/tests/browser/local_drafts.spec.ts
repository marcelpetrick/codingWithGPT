import { readFileSync } from 'node:fs'
import { saveToCloud, saveFile, recordProjectWrites } from '#tests/helpers/save_menu'
import { FREE_MAX_ASSET_BYTES_PER_USER } from '#values/zine_limits'
import { seedAssetsSummingToBytes } from '#tests/helpers/entitlement_fixtures'
import { test, timeTravel } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import { useFakeDisk } from '#tests/helpers/drive'
import limiter from '@adonisjs/limiter/services/main'
import { useFakeGoogleOAuth } from '#tests/helpers/fake_google_oauth'
import { UserFactory } from '#database/factories/user_factory'
import {
  createMinimalFanzineArchiveBytes,
  inspectFanzineArchive,
} from '#tests/helpers/fanzine_inspect'
import {
  watchEditorStorage,
  seedBrowserDraft,
  recoverBrowserDraft,
  recoverAccountDraft,
} from '#tests/helpers/local_drafts'

test.group('Local draft recovery', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.teardown(() => limiter.clear(['memory']))
  group.each.setup(async ({ context }) => {
    // Keep requests in the browser so delayed cloud writes can be intercepted.
    await context.browserContext.route('**/sw.js*', (request) => request.abort())
    await context.browserContext.initiateSession({ domain: process.env.HOST })
  })

  test('a phone keeps pending text in an editable file and starts blank after reload', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 320, height: 568 })
    await page.getByRole('button', { name: '+ Text', exact: true }).click()
    await page.getByLabel('Edit the zine text', { exact: true }).fill('A small press')
    const download = await saveFile(page)
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    const warnings: string[] = []
    page.once('dialog', (dialog) => {
      warnings.push(dialog.type())
      return dialog.accept()
    })
    await page.reload()
    assert.deepEqual(warnings, ['beforeunload'])
    await page.assertVisible(page.getByRole('button', { name: 'Start blank', exact: true }))
    await page.getByTestId('fanzine-file-input').setInputFiles({
      name: download.suggestedFilename(),
      mimeType: 'application/zip',
      buffer: readFileSync(await download.path()),
    })
    await page.assertVisible(page.getByText('Opened', { exact: false }).first())
    const reopened = await saveFile(page)
    assert.include(
      JSON.stringify(inspectFanzineArchive(await reopened.path()).document),
      'A small press'
    )
  })

  test('checking for an old draft leaves a clean browser without editor databases', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByTestId('editor-title-input').fill('My first edition')
    await saveFile(page)
    const databases = await page.evaluate<string[]>(
      `indexedDB.databases().then(entries => entries.map(entry => entry.name))`
    )
    assert.notInclude(databases, 'fanzines-local')
    assert.notInclude(databases, 'fanzines-cloud-handoff')
  })

  test('a guest can recover the same original after leaving without a confirmed download', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await seedBrowserDraft(page)
    await page.reload()
    const title = page.getByTestId('editor-title-input')
    await page.assertInputValue(title, '')
    await recoverBrowserDraft(page)
    await title.fill('Unsaved edits')
    const download = await saveFile(page)
    assert.equal(inspectFanzineArchive(await download.path()).manifest.title, 'Unsaved edits')
    page.once('dialog', (dialog) => dialog.accept())
    await page.reload()
    await recoverBrowserDraft(page)
  })

  test('clearing the only title in a recovered copy still warns before leaving', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await seedBrowserDraft(page)
    await page.reload()
    await recoverBrowserDraft(page)
    await page.getByTestId('editor-title-input').fill('')
    await page.getByRole('link', { name: 'Fanzines home', exact: true }).click()
    await page.assertVisible(page.getByRole('dialog', { name: 'Leave the editor?', exact: true }))
    await page.getByRole('button', { name: 'Stay', exact: true }).click()
    await page.assertNotExists(
      page.getByRole('button', { name: 'Recover browser draft', exact: true })
    )
  })

  test('a failed Google save locks on an account change even if the user declines a reload', async ({
    visit,
    route,
    browserContext,
  }) => {
    useFakeDisk()
    useFakeGoogleOAuth()
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const title = page.getByTestId('editor-title-input')
    await title.fill('Initial pages')
    await page.route('**/zines', (request) => request.abort('connectionfailed'), { times: 1 })
    await saveToCloud(page, 'Sign in to save to cloud')
    await page.assertText(page.getByTestId('cloud-save-status'), 'Save failed')
    await title.fill('My private edits')
    page.on('dialog', (dialog) => dialog.dismiss())
    await browserContext.loginAs(await UserFactory.create())
    await visit(route('localized.home', { locale: 'en' }))
    await page.assertVisible(page.getByText('Private tab locked', { exact: true }))
    await page.assertNotVisible(title)
  })

  test('after the cutoff a first visit can edit and reopen a file without IndexedDB', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    timeTravel('31 days')
    // A slow device clock must not reopen an expired server window.
    await browserContext.clock.setFixedTime(Date.now() - 2 * 86400000)
    const databases = await watchEditorStorage(browserContext)
    const page = await visit(route('localized.home', { locale: 'en' }))
    await page.assertNotExists(page.getByText('Browser draft recovery ends', { exact: false }))
    await page.getByRole('link', { name: 'Make my zine', exact: true }).click()
    await page.getByTestId('editor-title-input').fill('After the cutoff')
    const file = await saveFile(page)
    page.once('dialog', (dialog) => dialog.accept())
    await page.reload()
    await page.assertInputValue(page.getByTestId('editor-title-input'), '')
    await page.getByTestId('fanzine-file-input').setInputFiles({
      name: file.suggestedFilename(),
      mimeType: 'application/zip',
      buffer: readFileSync(await file.path()),
    })
    await page.assertInputValue(page.getByTestId('editor-title-input'), 'After the cutoff')
    assert.isFalse(
      await page.evaluate<boolean>(
        `JSON.stringify([localStorage, sessionStorage, history.state]).includes('After the cutoff')`
      )
    )
    assert.isEmpty(databases)
  })

  test('the announced cutoff closes recovery even in a tab left open', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const home = await visit(route('localized.home', { locale: 'en' }))
    const announcement = home.getByText('Browser draft recovery ends', { exact: false })
    await home.assertVisible(announcement)
    const cutoff = Date.parse((await announcement.locator('time').getAttribute('datetime'))!)
    const formatted = await announcement.locator('time').innerText()
    assert.closeTo(cutoff - Date.now(), 30 * 86400000, 30 * 60000)
    await home.getByRole('link', { name: 'Make my zine', exact: true }).click()
    await seedBrowserDraft(home)
    await browserContext.clock.install({ time: new Date(cutoff - 60000) })
    await home.reload()
    const recover = home.getByRole('button', { name: 'Recover browser draft', exact: true })
    await home.assertVisible(recover)
    await home.assertVisible(
      home.getByText(`Browser drafts are now read-only. Recovery ends ${formatted}.`, {
        exact: true,
      })
    )
    await browserContext.clock.fastForward(60000)
    await home.assertNotExists(recover)
    const databases = await watchEditorStorage(browserContext)
    await home.reload()
    await home.assertVisible(home.getByRole('button', { name: 'Start blank', exact: true }))
    await home.assertNotExists(recover)
    assert.isEmpty(databases)
  })

  test('guest and account recovery stay separate when two people share a browser', async ({
    visit,
    route,
    browserContext,
  }) => {
    const editor = route('localized.editor', { locale: 'en' })
    const guest = await visit(editor)
    await seedBrowserDraft(guest, { title: 'Guest copy' })
    await guest.close()
    const first = await UserFactory.create()
    await browserContext.loginAs(first)
    const page = await visit(editor)
    await seedBrowserDraft(page, { owner: 'account', title: 'Private copy' })
    await page.reload()
    await recoverBrowserDraft(page, 'Private copy')
    await browserContext.loginAs(await UserFactory.create())
    const other = await visit(editor)
    await seedBrowserDraft(other, { owner: 'account', title: 'Second account' })
    await other.reload()
    await recoverBrowserDraft(other, 'Second account')
    await page.assertVisible(page.getByText('Private tab locked', { exact: true }))
    await browserContext.clearCookies()
    const back = await visit(editor)
    await recoverBrowserDraft(back, 'Guest copy')
  })

  test('Back after logout in {where} only offers the guest draft')
    .with([{ where: 'this tab' }, { where: 'another tab' }])
    .run(async ({ visit, route, browserContext }, { where }) => {
      const editor = route('localized.editor', { locale: 'en' })
      const guest = await visit(editor)
      await seedBrowserDraft(guest, { title: 'Guest edition' })
      await guest.close()
      await browserContext.loginAs(await UserFactory.create())
      const page = await visit(editor)
      await recoverAccountDraft(page)
      await page.getByTestId('editor-title-input').fill('Private title')
      await page.getByRole('link', { name: 'Fanzines home', exact: true }).click()
      await page.getByRole('button', { name: 'Discard changes', exact: true }).click()
      await page.assertVisible(page.getByRole('button', { name: 'Account', exact: true }))
      const logout =
        where === 'another tab' ? await visit(route('localized.home', { locale: 'en' })) : page
      await logout.getByRole('button', { name: 'Account', exact: true }).click()
      await Promise.all([
        logout !== page ? page.waitForEvent('load') : undefined,
        logout.getByRole('menuitem', { name: 'Log out', exact: true }).click(),
      ])
      await page.assertVisible(page.getByRole('link', { name: 'Log in', exact: true }))
      await page.goBack()
      await page.assertPath(editor)
      await page.assertInputValue(page.getByTestId('editor-title-input'), '')
      await recoverBrowserDraft(page, 'Guest edition')
    })

  test('a recovered account copy waits for an explicit cloud save', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const writes = recordProjectWrites(page)
    await recoverAccountDraft(page)
    await page.clock.install()
    await page.getByTestId('editor-title-input').fill('Revised edition')
    await page.clock.fastForward('01:00')
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    assert.isEmpty(writes)
    await saveToCloud(page)
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    await page.reload()
    await page.assertInputValue(page.getByTestId('editor-title-input'), 'Revised edition')
  })

  test('an expired session cannot open an account draft from a stale editor', async ({
    visit,
    route,
    browserContext,
  }) => {
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await seedBrowserDraft(page, { owner: 'account' })
    await page.reload()
    const recover = page.getByRole('button', { name: 'Recover browser draft', exact: true })
    await page.assertVisible(recover)
    await browserContext.clearCookies()
    await recover.click()
    await page.assertVisible(
      page.getByText(
        'Couldn’t open this draft. Check your account and try again in the original browser.',
        { exact: true }
      )
    )
    await page.assertInputValue(page.getByTestId('editor-title-input'), '')
  })

  test('a full account can still recover the original photo and shape after a rejected save', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    useFakeDisk()
    const user = await UserFactory.create()
    await seedAssetsSummingToBytes(user, FREE_MAX_ASSET_BYTES_PER_USER)
    await browserContext.loginAs(user)
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await seedBrowserDraft(page, { owner: 'account', title: 'Photo edition', withPhoto: true })
    await page.reload()
    await recoverBrowserDraft(page, 'Photo edition')
    await page.getByTestId('editor-title-input').fill('Not saved')
    await saveToCloud(page)
    await page.assertTextContains(page.getByTestId('cloud-save-status'), 'Image storage full')
    page.once('dialog', (dialog) => dialog.accept())
    await page.reload()
    await recoverBrowserDraft(page, 'Photo edition')
    const file = await saveFile(page)
    const archive = inspectFanzineArchive(await file.path())
    assert.isTrue(archive.allHashesValid)
    assert.lengthOf(archive.assetPaths, 1)
    assert.include(archive.document.pages[1].elements[0].fillImage, {
      src: archive.document.pages[0].elements[0].src,
    })
  })

  test('ordinary Google login and first-edit cloud saving never open IndexedDB after retirement', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    timeTravel('31 days')
    await browserContext.clock.setFixedTime(Date.now())
    useFakeDisk()
    useFakeGoogleOAuth()
    const databases = await watchEditorStorage(browserContext)
    const page = await visit(route('localized.sessions.create', { locale: 'en' }))
    await page.getByRole('button', { name: 'Continue with Google', exact: true }).click()
    await page.getByRole('link', { name: 'Make my zine', exact: true }).click()
    await page.getByTestId('editor-title-input').fill('From my account')
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    await page.reload()
    await page.assertInputValue(page.getByTestId('editor-title-input'), 'From my account')
    assert.isEmpty(databases)
  })

  test('a Google save spanning the cutoff still restores its snapshot for manual retry', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    useFakeDisk()
    useFakeGoogleOAuth()
    const home = await visit(route('localized.home', { locale: 'en' }))
    const announcement = home.getByText('Browser draft recovery ends', { exact: false })
    const cutoff = Date.parse((await announcement.locator('time').getAttribute('datetime'))!)
    await home.close()
    const start = cutoff - 3600000
    timeTravel(new Date(start))
    await browserContext.clock.setFixedTime(start)
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByTestId('editor-title-input').fill('Across the deadline')
    await page.route('**/zines', (request) => request.abort('connectionfailed'), { times: 1 })
    await saveToCloud(page, 'Sign in to save to cloud')
    await page.assertText(page.getByTestId('cloud-save-status'), 'Save failed')
    timeTravel(new Date(start + 90 * 60000))
    await browserContext.clock.setFixedTime(start + 90 * 60000)
    const databases = await watchEditorStorage(browserContext)
    page.once('dialog', (dialog) => dialog.accept())
    await page.reload()
    await page.assertInputValue(page.getByTestId('editor-title-input'), 'Across the deadline')
    await page.getByRole('button', { name: 'Retry cloud save', exact: true }).click()
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    await page.reload()
    await page.assertInputValue(page.getByTestId('editor-title-input'), 'Across the deadline')
    assert.deepEqual([...new Set(databases)], ['fanzines-cloud-handoff'])
  })

  test('warns before leaving when browser storage is unavailable', async ({
    visit,
    route,
    browserContext,
  }) => {
    // Simulate a browser that denies access to IndexedDB.
    await browserContext.addInitScript(() => {
      Object.defineProperty(globalThis, 'indexedDB', {
        get() {
          throw new DOMException('Denied', 'SecurityError')
        },
      })
    })
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await page.getByLabel('Fanzine title', { exact: true }).fill('Still here')
    await page.getByRole('link', { name: 'Fanzines home', exact: true }).click()
    await page.getByRole('button', { name: 'Stay', exact: true }).click()
    await page.assertInputValue(page.getByTestId('editor-title-input'), 'Still here')
  })

  test('keeps the guest photo when Undo is pressed while preparing Google sign-in', async ({
    visit,
    route,
    assert,
  }) => {
    useFakeDisk()
    useFakeGoogleOAuth()
    const page = await visit(`${route('localized.editor', { locale: 'en' })}?template=photo-zine`)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.assertVisible(page.getByText('8 of 8 pages', { exact: true }))
    await page.getByTestId('page-tile-p1').click()
    await page
      .getByTestId('image-file-input')
      .setInputFiles(app.makePath('tests/fixtures/blue-600x300.png'))
    await page.assertVisible(page.getByText('blue-600x300.png', { exact: true }))
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')

    // Hold the cover request before the packer reaches the uploaded photo on page 1.
    const cover = '**/images/templates/photo-sunlit.webp'
    const resume = Promise.withResolvers<void>()
    await page.route(
      cover,
      async (request) => {
        await resume.promise
        await request.continue()
      },
      { times: 1 }
    )
    try {
      await Promise.all([
        page.waitForRequest(cover, { timeout: 10000 }),
        saveToCloud(page, 'Sign in to save to cloud'),
      ])
      await page.keyboard.press('Control+z')
      await page.assertVisible(page.getByText('blue-600x300.png', { exact: true }))
    } finally {
      resume.resolve()
    }

    await page.assertPathMatches(/^\/en\/zines\/\d+\/edit$/)
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    const download = await saveFile(page, 10000)
    const archive = inspectFanzineArchive(await download.path())
    assert.include(JSON.stringify(archive.document.pages[1]), 'blue-600x300.png')
    assert.isTrue(archive.allHashesValid)
  })

  test('keeps the editor open when a sign-in handoff cannot be stored', async ({
    visit,
    route,
    browserContext,
  }) => {
    await browserContext.addInitScript(() => {
      Object.defineProperty(globalThis, 'indexedDB', { value: undefined })
    })
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByLabel('Fanzine title', { exact: true }).fill('Preserve this')
    await saveToCloud(page, 'Sign in to save to cloud')
    await page.assertVisible(
      page.getByText('Could not prepare your draft before signing in.', { exact: true })
    )
  })

  test('retains the newer local edit when the cloud update after creation fails', async ({
    visit,
    route,
    browserContext,
  }) => {
    await browserContext.loginAs(await UserFactory.create())
    const editor = route('localized.editor', { locale: 'en' })
    const page = await visit(editor)
    const title = page.getByLabel('Fanzine title', { exact: true })
    await recoverAccountDraft(page)
    await title.fill('First version')
    const started = page.waitForRequest(
      (request) => request.method() === 'POST' && request.url().endsWith('/zines')
    )
    const release = Promise.withResolvers<void>()
    await page.route(
      '**/zines',
      async (request) => {
        await release.promise
        await request.continue()
      },
      { times: 1 }
    )
    await page.route('**/zines/*', (request) => request.abort('connectionfailed'), { times: 1 })
    await saveToCloud(page)
    await started
    await title.fill('Keep this revision')
    release.resolve()
    await page.assertText(page.getByTestId('cloud-save-status'), 'Save failed')
    const fresh = await visit(editor)
    await page.assertInputValue(title, 'Keep this revision')
    await recoverBrowserDraft(fresh)
  })

  test('does not upload a discarded draft after canceled sign-in and a later login', async ({
    visit,
    route,
    db,
  }) => {
    const options = { accessDenied: true }
    useFakeGoogleOAuth(options)
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByLabel('Fanzine title', { exact: true }).fill('Abandoned issue')
    await saveToCloud(page, 'Sign in to save to cloud')
    await page.assertVisible(page.getByText('You cancelled the Google sign-in.', { exact: true }))
    await page.assertPath('/en/editor')
    await page.assertInputValue(page.getByTestId('editor-title-input'), 'Abandoned issue')
    await page.getByTestId('editor-file-menu').click()
    await page.getByRole('menuitem', { name: 'New fanzine', exact: true }).click()
    await page.getByRole('button', { name: 'Discard and start over', exact: true }).click()
    await page.assertInputValue(page.getByTestId('editor-title-input'), '')
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await page.getByRole('link', { name: 'Fanzines home', exact: true }).click()
    options.accessDenied = false
    await page.getByRole('link', { name: 'Log in', exact: true }).click()
    await page.getByRole('button', { name: 'Continue with Google', exact: true }).click()
    await page.waitForURL((url) => url.pathname === '/en' || url.pathname === '/en/editor')
    if (new URL(page.url()).pathname === '/en')
      await page.getByRole('link', { name: 'Make my zine', exact: true }).click()
    await page.assertInputValue(page.getByTestId('editor-title-input'), '')
    await db.assertEmpty('zines')
  })

  test('keeps a new file-only document separate while the old cloud creation is in flight', async ({
    visit,
    route,
    browserContext,
  }) => {
    await browserContext.loginAs(await UserFactory.create())
    const editor = route('localized.editor', { locale: 'en' })
    const page = await visit(editor)
    const title = page.getByLabel('Fanzine title', { exact: true })
    const started = page.waitForRequest(
      (request) => request.method() === 'POST' && request.url().endsWith('/zines')
    )
    const release = Promise.withResolvers<void>()
    await page.route(
      '**/zines',
      async (request) => {
        await release.promise
        await request.continue()
      },
      { times: 1 }
    )
    await title.fill('Old cloud project')
    await started
    await page.getByTestId('editor-file-menu').click()
    await page.getByRole('menuitem', { name: 'New fanzine', exact: true }).click()
    await page.getByRole('button', { name: 'Discard and start over', exact: true }).click()
    await page.getByRole('button', { name: 'Work in a file only', exact: true }).click()
    await title.fill('New local project')
    const created = page.waitForResponse(
      (response) => response.request().method() === 'POST' && response.url().endsWith('/zines')
    )
    release.resolve()
    const response = await created
    await response.finished()
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await page.assertPath(editor)
    await page.assertNotExists(page.getByTestId('cloud-save-status'))
    await page.assertInputValue(title, 'New local project')
    page.once('dialog', (dialog) => dialog.accept())
    await page.reload()
    await page.assertInputValue(title, '')
  })

  test('offers the previous handoff again only when the file is unconfirmed ({decision})')
    .with([{ decision: 'confirmed' }, { decision: 'dismissed' }])
    .run(async ({ visit, route, browserContext, assert }, { decision }) => {
      await browserContext.loginAs(await UserFactory.create())
      const bytes = createMinimalFanzineArchiveBytes({
        title: 'Before update',
        coverText: 'Old edition',
      })
      // A previous release wrote the fixed pending key before leaving for Google.
      await browserContext.addInitScript(`
      const open = indexedDB.open('fanzines-cloud-handoff', 1)
      open.onupgradeneeded = () => {
        open.result.createObjectStore('drafts').put({
          intent:'save', savedAt:Date.now(), bytes:new Uint8Array(${JSON.stringify([...bytes])})
        }, 'pending')
      }
      open.onsuccess = () => open.result.close()
    `)
      const page = await visit(route('localized.home', { locale: 'en' }))
      await page.clock.install()
      page.once('dialog', (dialog) => dialog.accept())
      const downloaded = page.waitForEvent('download')
      await page.getByRole('link', { name: 'Make my zine', exact: true }).click()
      const file = await downloaded
      assert.equal(inspectFanzineArchive(await file.path()).manifest.title, 'Before update')
      await page.assertVisible(
        page.getByText('Download started · Check your files', { exact: true })
      )
      // The creator may switch to their files to check the download before responding.
      await page.clock.fastForward(30_000)
      const notice = page.getByRole('status').filter({ hasText: 'Download started' })
      await page.assertVisible(notice.getByRole('button', { name: 'I have the file', exact: true }))
      const confirmed = decision === 'confirmed'
      await notice
        .getByRole('button', { name: confirmed ? 'I have the file' : 'Close', exact: true })
        .click()
      await page.assertNotExists(notice)
      const prompts: string[] = []
      page.on('dialog', (dialog) => {
        prompts.push(dialog.message())
        return dialog.dismiss()
      })
      await page.reload()
      await page.assertVisible(page.getByRole('button', { name: 'Start blank', exact: true }))
      await page.assertInputValue(page.getByTestId('editor-title-input'), '')
      assert.lengthOf(prompts, confirmed ? 0 : 1)
      if (!confirmed) assert.include(prompts[0], 'temporary draft')
    })

  test('recovers a guest sign-in handoff after reloading mid-upload without clobbering the account draft', async ({
    visit,
    route,
    db,
  }) => {
    useFakeDisk()
    useFakeGoogleOAuth()
    const page = await visit(route('localized.sessions.create', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.getByRole('button', { name: 'Continue with Google', exact: true }).click()
    const open = page.getByRole('link', { name: 'Make my zine', exact: true })
    await open.click()
    const title = page.getByLabel('Fanzine title', { exact: true })
    await recoverAccountDraft(page)
    await title.fill('Account project')
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    const home = page.getByRole('link', { name: 'Fanzines home', exact: true })
    await home.click()
    await page.getByRole('button', { name: 'Discard changes', exact: true }).click()
    await page.getByRole('button', { name: 'Account', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Log out', exact: true }).click()
    await page.assertVisible(page.getByRole('link', { name: 'Log in', exact: true }))

    await open.click()
    await title.fill('Reloaded handoff')
    await page
      .getByTestId('image-file-input')
      .setInputFiles(app.makePath('tests/fixtures/blue-600x300.png'))
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')

    const started = Promise.withResolvers<void>()
    const release = Promise.withResolvers<void>()
    await page.route(
      '**/zine-assets',
      async (request) => {
        if (request.request().method() !== 'POST') return request.continue()
        started.resolve()
        await release.promise
        await request.continue().catch(() => {})
      },
      { times: 1 }
    )

    try {
      await saveToCloud(page, 'Sign in to save to cloud')
      await started.promise
      await page.assertInputValue(title, 'Reloaded handoff')
      await page.assertText(page.getByTestId('cloud-save-status'), 'Saving…')

      page.once('dialog', (dialog) => dialog.accept())
      const reloaded = page.reload()
      release.resolve()
      await reloaded

      await page.assertPathMatches(/^\/en\/zines\/\d+\/edit$/)
      await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
      await page.assertInputValue(title, 'Reloaded handoff')
      await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
      await db.assertCount('zines', 1)

      await home.click()
      await open.click()
      await recoverBrowserDraft(page)
    } finally {
      release.resolve()
    }
  })

  test('does not duplicate a cloud zine when reloading after POST /zines already committed', async ({
    visit,
    route,
    db,
  }) => {
    useFakeDisk()
    useFakeGoogleOAuth()
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const title = page.getByLabel('Fanzine title', { exact: true })
    await title.fill('Committed before reload')
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')

    const committed = Promise.withResolvers<void>()
    const release = Promise.withResolvers<void>()
    await page.route(
      '**/zines',
      async (request) => {
        if (request.request().method() !== 'POST') return request.continue()
        await request.fetch()
        committed.resolve()
        await release.promise
        await request.abort('aborted').catch(() => {})
      },
      { times: 1 }
    )

    try {
      await saveToCloud(page, 'Sign in to save to cloud')
      await committed.promise
      await db.assertCount('zines', 1)
      await page.assertText(page.getByTestId('cloud-save-status'), 'Saving…')

      page.once('dialog', (dialog) => dialog.accept())
      // Keep the response in flight until the old document has actually unloaded.
      await page.reload()
      release.resolve()

      await page.assertPathMatches(/^\/en\/zines\/\d+\/edit$/)
      await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
      await page.assertInputValue(title, 'Committed before reload')
      await db.assertCount('zines', 1)
    } finally {
      release.resolve()
    }
  })

  test('keeps a failed sign-in handoff recoverable across reload without auto-retrying', async ({
    visit,
    route,
    db,
    assert,
  }) => {
    useFakeDisk()
    useFakeGoogleOAuth()
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const title = page.getByLabel('Fanzine title', { exact: true })
    await title.fill('Manual retry handoff')
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')

    let failFirst = true
    let postCount = 0
    await page.route('**/zines', async (request) => {
      if (request.request().method() !== 'POST') return request.continue()
      postCount += 1
      if (failFirst) {
        failFirst = false
        await request.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Temporary failure' }),
        })
        return
      }
      await request.continue()
    })

    await saveToCloud(page, 'Sign in to save to cloud')
    await page.assertText(page.getByTestId('cloud-save-status'), 'Save failed')
    await page.assertVisible(page.getByRole('button', { name: 'Retry cloud save', exact: true }))
    assert.equal(postCount, 1)

    page.once('dialog', (dialog) => dialog.accept())
    await page.reload()

    await page.assertInputValue(title, 'Manual retry handoff')
    await page.assertText(page.getByTestId('cloud-save-status'), 'Save failed')
    await page.assertNotExists(page.getByTestId('local-save-status'))
    await page.assertVisible(page.getByRole('button', { name: 'Retry cloud save', exact: true }))
    assert.equal(postCount, 1)

    await page.getByRole('button', { name: 'Retry cloud save', exact: true }).click()
    await page.assertPathMatches(/^\/en\/zines\/\d+\/edit$/)
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    assert.equal(postCount, 2)
    await db.assertCount('zines', 1)
  })

  test('does not let another tab consume an in-flight sign-in handoff', async ({
    visit,
    route,
    db,
  }) => {
    useFakeDisk()
    useFakeGoogleOAuth()
    const editor = route('localized.editor', { locale: 'en' })
    const page = await visit(editor)
    await page.setViewportSize({ width: 1440, height: 900 })
    const title = page.getByLabel('Fanzine title', { exact: true })
    await title.fill('Tab one handoff')
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')

    const started = Promise.withResolvers<void>()
    const release = Promise.withResolvers<void>()
    await page.route(
      '**/zines',
      async (request) => {
        if (request.request().method() !== 'POST') return request.continue()
        started.resolve()
        await release.promise
        await request.continue().catch(() => {})
      },
      { times: 1 }
    )

    try {
      await saveToCloud(page, 'Sign in to save to cloud')
      await started.promise
      await page.assertText(page.getByTestId('cloud-save-status'), 'Saving…')

      const other = await visit(editor)
      await other.setViewportSize({ width: 1440, height: 900 })
      await other.assertInputValue(other.getByLabel('Fanzine title', { exact: true }), '')
      await other.assertNotExists(other.getByTestId('cloud-save-status'))

      release.resolve()
      await page.assertPathMatches(/^\/en\/zines\/\d+\/edit$/)
      await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
      await db.assertCount('zines', 1)
    } finally {
      release.resolve()
    }
  })

  test('does not upload an unclaimed handoff after canceled sign-in and a later /login', async ({
    visit,
    route,
    db,
  }) => {
    const options = { accessDenied: true }
    useFakeGoogleOAuth(options)
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.getByLabel('Fanzine title', { exact: true }).fill('Canceled sign-in draft')
    await saveToCloud(page, 'Sign in to save to cloud')
    await page.assertVisible(page.getByText('You cancelled the Google sign-in.', { exact: true }))

    await page.assertPath('/en/editor')
    await page.assertInputValue(page.getByTestId('editor-title-input'), 'Canceled sign-in draft')
    await page.assertNotExists(page.getByTestId('cloud-save-status'))
    options.accessDenied = false
    page.once('dialog', (dialog) => dialog.accept())
    // flow-allow testing.md: visit would open a new tab and miss a leftover key in this tab.
    await page.goto(route('localized.sessions.create', { locale: 'en' }))
    await page.getByRole('button', { name: 'Continue with Google', exact: true }).click()
    await page.waitForURL((url) => url.pathname === '/en' || url.pathname === '/en/editor')
    if (new URL(page.url()).pathname === '/en') {
      await page.getByRole('link', { name: 'Make my zine', exact: true }).click()
    }

    await page.assertInputValue(page.getByTestId('editor-title-input'), '')
    await page.assertNotExists(page.getByTestId('cloud-save-status'))
    await db.assertEmpty('zines')
  })

  test('saves edits made after a committed handoff response was lost before retry', async ({
    visit,
    route,
    db,
  }) => {
    useFakeDisk()
    useFakeGoogleOAuth()
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const title = page.getByLabel('Fanzine title', { exact: true })
    await title.fill('Original handoff')
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')

    await page.route(
      '**/zines',
      async (request) => {
        if (request.request().method() !== 'POST') return request.continue()
        await request.fetch()
        await request.abort('connectionfailed')
      },
      { times: 1 }
    )

    await saveToCloud(page, 'Sign in to save to cloud')
    await page.assertText(page.getByTestId('cloud-save-status'), 'Save failed')
    await db.assertCount('zines', 1)

    await title.fill('Edited before retry')
    await page.getByRole('button', { name: 'Retry cloud save', exact: true }).click()
    await page.assertPathMatches(/^\/en\/zines\/\d+\/edit$/)
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    await db.assertCount('zines', 1)

    await page.reload()
    await page.assertInputValue(title, 'Edited before retry')
  })

  test('saves the local side of a stale sign-in retry as an independent copy', async ({
    visit,
    route,
    db,
  }) => {
    useFakeDisk()
    useFakeGoogleOAuth()
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const title = page.getByLabel('Fanzine title', { exact: true })
    await title.fill('Handoff v1')
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')

    await page.route(
      '**/zines',
      async (request) => {
        if (request.request().method() !== 'POST') return request.continue()
        await request.fetch()
        await request.abort('connectionfailed')
      },
      { times: 1 }
    )

    await saveToCloud(page, 'Sign in to save to cloud')
    await page.assertText(page.getByTestId('cloud-save-status'), 'Save failed')
    await db.assertCount('zines', 1)

    const other = await visit(route('localized.zines.index', { locale: 'en' }))
    await other.setViewportSize({ width: 1280, height: 800 })
    await other.getByRole('heading', { name: 'Handoff v1', exact: true }).getByRole('link').click()
    const otherTitle = other.getByTestId('editor-title-input')
    await otherTitle.fill('Tab two v2')
    await otherTitle.press('Control+s')
    await other.assertText(other.getByTestId('cloud-save-status'), 'Saved')

    await title.fill('My local edits')
    await page.getByRole('button', { name: 'Retry cloud save', exact: true }).click()
    await page.assertVisible(page.getByTestId('cloud-conflict-modal'))
    await page.getByRole('button', { name: 'Save my edits as a copy', exact: true }).click()
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    await page.reload()
    await page.assertInputValue(title, 'My local edits')
    await other.reload()
    await other.assertInputValue(otherTitle, 'Tab two v2')
  })

  test('clears an abandoned sign-in handoff after confirming an in-app navigation', async ({
    visit,
    route,
    db,
  }) => {
    useFakeDisk()
    useFakeGoogleOAuth()
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const title = page.getByLabel('Fanzine title', { exact: true })
    await title.fill('Abandoned handoff')
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')

    await page.route(
      '**/zines',
      async (request) => {
        if (request.request().method() !== 'POST') return request.continue()
        await request.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Temporary failure' }),
        })
      },
      { times: 1 }
    )

    await saveToCloud(page, 'Sign in to save to cloud')
    await page.assertText(page.getByTestId('cloud-save-status'), 'Save failed')

    await page.getByRole('link', { name: 'Fanzines home', exact: true }).click()
    await page.getByRole('button', { name: 'Discard changes', exact: true }).click()
    await page.getByRole('link', { name: 'Make my zine', exact: true }).click()

    await page.assertInputValue(title, '')
    await page.assertNotExists(page.getByTestId('cloud-save-status'))
    await db.assertEmpty('zines')
  })

  test('starts a separate cloud project when replacing a failed handoff with a template', async ({
    visit,
    route,
  }) => {
    useFakeDisk()
    useFakeGoogleOAuth()
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const title = page.getByLabel('Fanzine title', { exact: true })
    await title.fill('Replaced handoff')
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')

    await page.route(
      '**/zines',
      async (request) => {
        if (request.request().method() !== 'POST') return request.continue()
        await request.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Temporary failure' }),
        })
      },
      { times: 1 }
    )

    await saveToCloud(page, 'Sign in to save to cloud')
    await page.assertText(page.getByTestId('cloud-save-status'), 'Save failed')
    await page.assertNotExists(page.getByTestId('local-save-status'))

    await page.getByRole('button', { name: 'Templates', exact: true }).click()
    await page.getByRole('button', { name: 'Start with Photo zine', exact: true }).click()
    await page.getByRole('button', { name: 'Discard changes and start', exact: true }).click()

    await page.assertNotExists(page.getByTestId('cloud-save-status'))
    await page.assertVisible(page.getByText('Save to cloud on first edit', { exact: true }))
    await title.fill('New template draft')
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')

    const library = await visit(route('localized.zines.index', { locale: 'en' }))
    await library.assertElementsCount(library.getByRole('article'), 1)
    await library
      .getByRole('heading', { name: 'New template draft', exact: true })
      .getByRole('link')
      .click()
    await library.assertVisible(library.getByText('8 of 8 pages', { exact: true }))
  })
})
