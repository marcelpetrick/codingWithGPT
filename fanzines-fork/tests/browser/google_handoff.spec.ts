import {
  downloadByShortcut,
  recordProjectWrites,
  saveFile,
  saveToCloud,
} from '#tests/helpers/save_menu'
import { UserFactory } from '#database/factories/user_factory'
import {
  formerFanzineLimits,
  seedAssetsSummingToBytes,
  seedDraftZinesForUser,
} from '#tests/helpers/entitlement_fixtures'
import { FREE_MAX_ASSET_BYTES_PER_USER } from '#values/zine_limits'
import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import limiter from '@adonisjs/limiter/services/main'
import { useFakeDisk } from '#tests/helpers/drive'
import { useFakeGoogleOAuth } from '#tests/helpers/fake_google_oauth'
import {
  createMinimalFanzineArchiveBytes,
  inspectFanzineArchive,
} from '#tests/helpers/fanzine_inspect'

test.group('Google editor sign-in', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(async ({ context }) => {
    await context.browserContext.initiateSession({ domain: process.env.HOST })
    return () => limiter.clear(['memory'])
  })

  test('a refused tab key keeps the live canvas available for download and retry', async ({
    visit,
    route,
    assert,
  }) => {
    useFakeDisk()
    useFakeGoogleOAuth()
    const editor = route('localized.editor', { locale: 'en' })
    const page = await visit(editor)
    const title = page.getByTestId('editor-title-input')
    await title.fill('Still editing')
    // The browser can allow IndexedDB while blocking session storage writes.
    await page.evaluate(() => {
      const set = Storage.prototype.setItem
      Storage.prototype.setItem = function (key, value) {
        if (this !== sessionStorage) return set.call(this, key, value)
        Storage.prototype.setItem = set
        throw new DOMException('Storage full', 'QuotaExceededError')
      }
    })
    await saveToCloud(page, 'Sign in to save to cloud')
    await page.assertVisible(
      page.getByText('Could not prepare your draft before signing in.', { exact: true })
    )
    await page.assertPath(editor)
    await title.fill('Latest edit')
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 5000 }),
      page
        .getByRole('button', { name: 'Download .fanzine backup', exact: true })
        .click({ timeout: 5000 }),
    ])
    assert.equal(inspectFanzineArchive(await download.path()).manifest.title, 'Latest edit')
    await page.getByRole('button', { name: 'Retry', exact: true }).click()
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    await page.reload()
    await page.assertInputValue(title, 'Latest edit')
  })

  test('reload after a lost response restores only the original snapshot until manual retry', async ({
    visit,
    route,
  }) => {
    useFakeDisk()
    useFakeGoogleOAuth()
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const title = page.getByTestId('editor-title-input')
    await title.fill('Original pages')
    // WebKit can drop multipart data when replaying an intercepted POST.
    // Send it unchanged and simulate losing only the first successful response.
    let dropped = false
    await page.exposeFunction('loseFirstSave', () => {
      if (dropped) return false
      dropped = true
      return true
    })
    await page.addInitScript(`
      const send = window.fetch
      window.fetch = async (...args) => {
        const response = await send(...args)
        if (response.ok && new URL(response.url).pathname === '/zines' &&
            args[1]?.method === 'POST' && await window.loseFirstSave()) {
          throw new TypeError('Connection lost')
        }
        return response
      }
    `)
    await saveToCloud(page, 'Sign in to save to cloud')
    const status = page.getByTestId('cloud-save-status')
    await page.assertText(status, 'Save failed')
    const library = await visit(route('localized.zines.index', { locale: 'en' }))
    const saved = library.getByRole('heading', { name: 'Original pages', exact: true })
    await library.assertVisible(saved)
    await title.fill('Only in memory')
    page.once('dialog', (dialog) => dialog.accept())
    await page.reload()
    await page.assertInputValue(title, 'Original pages')
    await page.assertText(status, 'Save failed')
    await page
      .getByTestId('image-file-input')
      .setInputFiles(app.makePath('tests/fixtures/blue-600x300.png'))
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    await page.getByRole('button', { name: 'Retry cloud save', exact: true }).click()
    await page.assertText(status, 'Saved')
    await page.reload()
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    await library.reload()
    await library.assertVisible(saved)
    await library.assertElementsCount('article', 1)
  })

  test('retry does not extend the two-hour recovery window', async ({
    visit,
    route,
    browserContext,
  }) => {
    await browserContext.route('**/sw.js*', (request) => request.abort())
    useFakeDisk()
    useFakeGoogleOAuth()
    const start = Date.now()
    await browserContext.clock.setFixedTime(start)
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const title = page.getByTestId('editor-title-input')
    await title.fill('Time-limited snapshot')
    await page.route('**/zines', (request) => request.abort('connectionfailed'))
    await saveToCloud(page, 'Sign in to save to cloud')
    const status = page.getByTestId('cloud-save-status')
    await page.assertText(status, 'Save failed')
    await browserContext.clock.setFixedTime(start + 60 * 60 * 1000)
    await Promise.all([
      page.waitForRequest('**/zines', { timeout: 5000 }),
      page.getByRole('button', { name: 'Retry cloud save', exact: true }).click(),
    ])
    await page.assertText(status, 'Save failed')
    await browserContext.clock.setFixedTime(start + 2 * 60 * 60 * 1000)
    page.once('dialog', (dialog) => dialog.accept())
    await page.reload()
    const expired = page.getByText('The two-hour sign-in recovery period has ended.', {
      exact: true,
    })
    await page.assertVisible(expired)
    await page.assertInputValue(title, '')
    await page.reload()
    await page.assertInputValue(title, '')
    await page.assertNotExists(expired)
  })

  test('canceling publication leaves one private fanzine with the guest photo and text', async ({
    visit,
    route,
    assert,
  }) => {
    useFakeDisk()
    useFakeGoogleOAuth()
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 390, height: 844 })
    await page
      .getByTestId('image-file-input')
      .setInputFiles(app.makePath('tests/fixtures/blue-600x300.png'))
    await page.assertVisible(page.getByRole('button', { name: 'Delete', exact: true }))
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: '+ Text', exact: true }).click()
    await page.getByLabel('Edit the zine text', { exact: true }).fill('Unfinished text')
    await page.getByTestId('editor-file-menu').click()
    await page.getByRole('menuitem', { name: 'Share', exact: true }).click()
    await page.assertVisible(
      page.getByRole('dialog', { name: 'Save a private copy first?', exact: true })
    )
    await page.getByRole('button', { name: 'Sign in to save and share', exact: true }).click()
    const share = page.getByRole('dialog', { name: 'Share digital fanzine', exact: true })
    await page.assertVisible(share)
    await share.getByRole('button', { name: 'Close', exact: true }).click()
    await page.getByTestId('editor-file-menu').click()
    await page.getByRole('menuitem', { name: 'My fanzines', exact: true }).click()
    await page.assertVisible(page.getByText('Private draft', { exact: true }))
    await page
      .getByRole('heading', { name: 'Untitled fanzine', exact: true })
      .getByRole('link')
      .click()
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    const download = await saveFile(page, 10000)
    const archive = inspectFanzineArchive(await download.path())
    assert.include(JSON.stringify(archive.document.pages), 'Unfinished text')
    assert.lengthOf(archive.assetPaths, 1)
    assert.isTrue(archive.allHashesValid)
  })

  test('a Google return in another tab cannot claim that tab’s earlier Save', async ({
    visit,
    route,
    browserContext,
  }) => {
    await browserContext.route('**/sw.js*', (request) => request.abort())
    useFakeDisk()
    useFakeGoogleOAuth()
    const editor = route('localized.editor', { locale: 'en' })
    const first = await visit(editor)
    const second = await visit(editor)
    const callback = route('social_auth.callback', { provider: 'google' })
    for (const [page, name] of [
      [first, 'First tab'],
      [second, 'Second tab'],
    ] as const) {
      await page.getByTestId('editor-title-input').fill(name)
      await page.route(
        `**${callback}*`,
        (request) => request.fulfill({ contentType: 'text/html', body: 'Google consent' }),
        { times: 1 }
      )
      await saveToCloud(page, 'Sign in to save to cloud')
      await page.assertPath(callback)
    }
    // flow-allow testing.md: visit would create a third tab without the first tab's key.
    await first.goto(second.url())
    await first.assertPath(editor)
    await first.assertInputValue(first.getByTestId('editor-title-input'), '')
    await first.assertNotExists(first.getByTestId('cloud-save-status'))
    const library = await visit(route('localized.zines.index', { locale: 'en' }))
    await library.assertVisible(library.getByText('No saved fanzines yet', { exact: true }))
  })

  test('a different account cannot recover the failed snapshot on reload', async ({
    visit,
    route,
    browserContext,
  }) => {
    await browserContext.route('**/sw.js*', (request) => request.abort())
    useFakeDisk()
    useFakeGoogleOAuth()
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const title = page.getByTestId('editor-title-input')
    await title.fill('First account only')
    await page.route('**/zines', (request) => request.abort('connectionfailed'), { times: 1 })
    await saveToCloud(page, 'Sign in to save to cloud')
    await page.assertText(page.getByTestId('cloud-save-status'), 'Save failed')
    await browserContext.loginAs(await UserFactory.create())
    page.once('dialog', (dialog) => dialog.accept())
    await page.reload()
    await page.assertInputValue(title, '')
    await page.assertNotExists(page.getByTestId('cloud-save-status'))
  })

  test('a full account can retry Share with the edited canvas after removing a photo', async ({
    visit,
    route,
  }) => {
    useFakeDisk()
    const account = await UserFactory.create()
    await account.linkSocialIdentity('google', useFakeGoogleOAuth())
    await seedAssetsSummingToBytes(account, FREE_MAX_ASSET_BYTES_PER_USER)
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page
      .getByTestId('image-file-input')
      .setInputFiles(app.makePath('tests/fixtures/blue-600x300.png'))
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    await page.getByTestId('editor-file-menu').click()
    await page.getByRole('menuitem', { name: 'Share', exact: true }).click()
    await page.getByRole('button', { name: 'Sign in to save and share', exact: true }).click()
    await page.assertTextContains(page.getByTestId('cloud-save-status'), 'Image storage full')
    await page.assertNotExists(page.getByTestId('publish-zine-btn'))
    await page.assertVisible(
      page.getByRole('button', { name: 'Download .fanzine backup', exact: true })
    )
    await page.getByTestId('editor-title-input').fill('Edited after quota failure')
    await page.getByTestId('active-page').click()
    await page.keyboard.press('Delete')
    await page.assertVisible(page.getByText('0 of 8 pages', { exact: true }))
    await page.getByRole('button', { name: 'Retry cloud save', exact: true }).click()
    await page.assertVisible(page.getByTestId('publish-zine-btn'))
    const library = await visit(route('localized.zines.index', { locale: 'en' }))
    await library.assertVisible(library.getByText('Private draft', { exact: true }))
    await library.assertVisible(
      library.getByRole('heading', { name: 'Edited after quota failure', exact: true })
    )
  })

  test('a rejected Google sign-in restores text even without a browser draft ({reason})')
    .with([
      { reason: 'state mismatch', google: { stateMisMatch: true } },
      { reason: 'profile unavailable', google: { userFetchFailed: true } },
      { reason: 'missing email', google: { user: { email: null } } },
      { reason: 'provider error', google: { hasError: true } },
      { reason: 'cancellation', google: { accessDenied: true } },
    ])
    .run(async ({ visit, route, browserContext, assert }, { google }) => {
      useFakeGoogleOAuth(google)
      // Only the separate browser draft is unavailable.
      await browserContext.addInitScript(`
        const open = indexedDB.open.bind(indexedDB)
        indexedDB.open = (name, version) => {
          if (name === 'fanzines-local') throw new DOMException('Denied', 'SecurityError')
          return open(name, version)
        }
      `)
      const editor = route('localized.editor', { locale: 'en' })
      const page = await visit(editor)
      await page.getByRole('button', { name: 'Text', exact: true }).first().click()
      await page.getByLabel('Edit the zine text', { exact: true }).fill('Unsent words')
      await saveToCloud(page, 'Sign in to save to cloud')
      await page.assertVisible(page.getByRole('alert'))
      await page.assertPath(editor)
      await page.assertNotExists(page.getByTestId('cloud-save-status'))
      await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 5000 }),
        downloadByShortcut(page),
      ])
      assert.include(
        JSON.stringify(inspectFanzineArchive(await download.path()).document.pages),
        'Unsent words'
      )
    })

  test('Google sign-in saves and publishes beyond {count} fanzines on {plan}')
    .with(formerFanzineLimits)
    .run(async ({ visit, route, assert }, { count, grant }) => {
      useFakeDisk()
      const account = await UserFactory.create()
      await account.linkSocialIdentity('google', useFakeGoogleOAuth())
      await grant?.(account)
      await seedDraftZinesForUser(account, count)
      const page = await visit(route('localized.editor', { locale: 'en' }))
      await page.getByTestId('editor-title-input').fill('Next edition')
      await page.getByRole('button', { name: 'Text', exact: true }).first().click()
      await page.getByLabel('Edit the zine text', { exact: true }).fill('For our readers')
      await page.getByTestId('editor-file-menu').click()
      await page.getByRole('menuitem', { name: 'Share', exact: true }).click()
      await page.getByRole('button', { name: 'Sign in to save and share', exact: true }).click()
      await page.getByRole('button', { name: 'Publish link', exact: true }).click()
      await page.getByRole('button', { name: 'Confirm publication', exact: true }).click()
      const [reader] = await Promise.all([
        page.waitForEvent('popup'),
        page.getByRole('link', { name: 'Open digital reader', exact: true }).click(),
      ])
      await reader.getByTestId('published-zine-reader').waitFor()
      assert.include(await reader.title(), 'Next edition')
      const library = await visit(route('localized.zines.index', { locale: 'en' }))
      await library.assertVisible(library.getByText(`Fanzines (${count + 1})`, { exact: true }))
      await library.assertVisible(
        library.getByRole('heading', { name: 'Next edition', exact: true })
      )
    })

  test('a previous draft limit failure offers manual retry without an upgrade', async ({
    visit,
    route,
    browserContext,
  }) => {
    useFakeDisk()
    const user = await UserFactory.create()
    await seedDraftZinesForUser(user, 10)
    await browserContext.loginAs(user)
    const bytes = createMinimalFanzineArchiveBytes({
      title: 'Recovered issue',
      coverText: 'My pages',
    })
    const page = await visit(route('localized.zines.index', { locale: 'en' }))
    // flow-allow flow-design-tests: only the previous editor could persist this count rejection.
    await page.evaluate(`new Promise((resolve, reject) => {
      const key = crypto.randomUUID()
      const open = indexedDB.open('fanzines-cloud-handoff', 1)
      open.onupgradeneeded = () => open.result.createObjectStore('drafts')
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const transaction = open.result.transaction('drafts', 'readwrite')
        transaction.oncomplete = () => {
          sessionStorage.setItem('fanzines-cloud-handoff', key)
          resolve()
        }
        transaction.onabort = () => reject(transaction.error)
        transaction.objectStore('drafts').put({
          intent: 'save', userId: ${user.id}, status: 'failed', savedAt: Date.now(),
          failedSave: { quota: 'drafts', asCopy: true, canUpgrade: true },
          bytes: new Uint8Array(${JSON.stringify(bytes)}),
        }, key)
        open.result.close()
      }
    })`)
    // flow-allow testing.md: a new visit would lose the sign-in tab's session storage.
    await page.goto(route('localized.editor', { locale: 'en' }))
    const retry = page.getByRole('button', { name: 'Retry cloud save', exact: true })
    await page.assertVisible(retry)
    await page.assertNotExists(page.getByRole('link', { name: 'Upgrade to Pro', exact: true }))
    await page.assertNotExists(page.getByRole('link', { name: 'Manage storage', exact: true }))
    await retry.click()
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    await page.reload()
    await page.assertInputValue(page.getByTestId('editor-title-input'), 'Recovered issue')
  })

  test('finishes a tab-scoped Save started by the previous editor', async ({
    visit,
    route,
    browserContext,
  }) => {
    useFakeDisk()
    useFakeGoogleOAuth()
    // The old editor had already received a session and CSRF cookie before OAuth.
    await browserContext.request.get(route('localized.sessions.create', { locale: 'en' }))
    await browserContext.setSession({ auth_editor_intent: true, auth_locale: 'en' })
    const bytes = createMinimalFanzineArchiveBytes({
      title: 'Before release',
      coverText: 'Old pages',
    })
    // A previous release sent no key to Google and marked its tab snapshot pending.
    await browserContext.addInitScript(`
      const open = indexedDB.open('fanzines-cloud-handoff', 1)
      open.onupgradeneeded = () => {
        const key = crypto.randomUUID()
        sessionStorage.setItem('fanzines-cloud-handoff', key)
        open.result.createObjectStore('drafts').put({
          intent:'save', status:'pending', guestRevision:4, savedAt:Date.now(), bytes:new Uint8Array(${JSON.stringify(bytes)})
        }, key)
      }
      open.onsuccess = () => open.result.close()
    `)
    const page = await visit(route('social_auth.callback', { provider: 'google' }))
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    await page.reload()
    await page.assertInputValue(page.getByTestId('editor-title-input'), 'Before release')
  })

  test('another login page cannot change the language of a canceled editor sign-in', async ({
    visit,
    route,
    browserContext,
  }) => {
    await browserContext.route('**/sw.js*', (request) => request.abort())
    useFakeGoogleOAuth({ accessDenied: true })
    const editor = route('localized.editor', { locale: 'fr' })
    const page = await visit(editor)
    const callback = route('social_auth.callback', { provider: 'google' })
    await page.route(
      `**${callback}*`,
      (request) => request.fulfill({ contentType: 'text/html', body: 'Google consent' }),
      { times: 1 }
    )
    await page.getByTestId('editor-title-input').fill('Édition privée')
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Se connecter pour enregistrer', exact: true }).click()
    await page.assertPath(callback)
    await visit(route('localized.sessions.create', { locale: 'en' }))
    await page.reload()
    await page.assertPath(editor)
    await page.assertVisible(
      page.getByText('Vous avez annulé la connexion avec Google.', { exact: true })
    )
    await page.assertInputValue(page.getByTestId('editor-title-input'), 'Édition privée')
  })

  test('declining the private copy leaves the {creator} in the editor')
    .with([{ creator: 'guest' }, { creator: 'signed-in creator' }])
    .run(async ({ visit, route, browserContext, assert }, { creator }) => {
      useFakeGoogleOAuth()
      if (creator !== 'guest') await browserContext.loginAs(await UserFactory.create())
      const editor = route('localized.editor', { locale: 'en' })
      const page = await visit(editor)
      const writes = recordProjectWrites(page)
      await page.clock.install()
      await page.getByRole('button', { name: 'Text', exact: true }).first().click()
      await page.getByLabel('Edit the zine text', { exact: true }).fill('Keep private')
      await page.getByTestId('editor-file-menu').click()
      await page.getByRole('menuitem', { name: 'Share', exact: true }).click()
      const cancel = page.getByRole('button', { name: 'Cancel', exact: true })
      await page.assertVisible(cancel)
      await page.clock.fastForward('01:00')
      await cancel.click()
      await page.clock.fastForward('01:00')
      assert.isEmpty(writes)
      await page.assertPath(editor)
      await page.assertNotExists(page.getByTestId('cloud-save-status'))
      await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
      if (creator === 'guest') return
      const library = await visit(route('localized.zines.index', { locale: 'en' }))
      await library.assertVisible(library.getByText('No saved fanzines yet', { exact: true }))
    })

  test('a rejected write of failure details cannot trigger a new upload on reload', async ({
    visit,
    route,
    browserContext,
  }) => {
    await browserContext.route('**/sw.js*', (request) => request.abort())
    useFakeDisk()
    useFakeGoogleOAuth()
    await browserContext.addInitScript(`
      const put = IDBObjectStore.prototype.put
      IDBObjectStore.prototype.put = function (record, ...args) {
        const request = put.call(this, record, ...args)
        if (record?.status === 'failed') {
          request.onsuccess = () => this.transaction.abort()
        }
        return request
      }
    `)
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const title = page.getByTestId('editor-title-input')
    await title.fill('Still recoverable')
    await page.route('**/zines', (request) => request.abort('connectionfailed'), { times: 1 })
    await saveToCloud(page, 'Sign in to save to cloud')
    await page.assertText(page.getByTestId('cloud-save-status'), 'Save failed')
    page.once('dialog', (dialog) => dialog.accept())
    await page.reload()
    await page.assertInputValue(title, 'Still recoverable')
    await page.assertText(page.getByTestId('cloud-save-status'), 'Save failed')
    const library = await visit(route('localized.zines.index', { locale: 'en' }))
    await library.assertVisible(library.getByText('No saved fanzines yet', { exact: true }))
  })

  test('Share waits for a new photo still decoding when the private copy is created', async ({
    visit,
    route,
    browserContext,
    cleanup,
    assert,
  }) => {
    await browserContext.route('**/sw.js*', (request) => request.abort())
    useFakeDisk()
    useFakeGoogleOAuth()
    const releaseRead = Promise.withResolvers<void>()
    const releaseSave = Promise.withResolvers<void>()
    cleanup(() => {
      releaseRead.resolve()
      releaseSave.resolve()
    })
    await browserContext.exposeFunction('allowFileRead', () => releaseRead.promise)
    await browserContext.addInitScript(`
      const read = File.prototype.arrayBuffer
      File.prototype.arrayBuffer = async function () {
        await globalThis.allowFileRead()
        return read.call(this)
      }
    `)
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByRole('button', { name: 'Text', exact: true }).first().click()
    await page.getByLabel('Edit the zine text', { exact: true }).fill('Photo to follow')
    await page.route(
      '**/zines',
      async (request) => {
        await releaseSave.promise
        await request.continue()
      },
      { times: 1 }
    )
    await page.getByTestId('editor-file-menu').click()
    await page.getByRole('menuitem', { name: 'Share', exact: true }).click()
    await Promise.all([
      page.waitForRequest('**/zines', { timeout: 5000 }),
      page.getByRole('button', { name: 'Sign in to save and share', exact: true }).click(),
    ])
    await page
      .getByTestId('image-file-input')
      .setInputFiles(app.makePath('tests/fixtures/blue-600x300.png'))
    releaseSave.resolve()
    const status = page.getByTestId('cloud-save-status')
    await page.assertText(status, 'Only in this tab')
    releaseRead.resolve()
    await page.assertVisible(page.getByTestId('publish-zine-btn'))
    assert.equal(await status.innerText(), 'Saved')
    await page.reload()
    await page.assertText(status, 'Saved')
    const download = await saveFile(page, 10000)
    assert.lengthOf(inspectFanzineArchive(await download.path()).assetPaths, 1)
  })
})
