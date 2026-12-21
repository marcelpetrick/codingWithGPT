import { recoverAccountDraft, recoverBrowserDraft } from '#tests/helpers/local_drafts'
import { saveToCloud, saveFile } from '#tests/helpers/save_menu'
import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { urlFor } from '@adonisjs/core/services/url_builder'
import testUtils from '@adonisjs/core/services/test_utils'
import { useFakeDisk } from '#tests/helpers/drive'
import limiter from '@adonisjs/limiter/services/main'
import { UserFactory } from '#database/factories/user_factory'
import {
  grantProAnnual,
  seedAssetsSummingToBytes,
  seedDraftZinesForUser,
} from '#tests/helpers/entitlement_fixtures'
import {
  openSavedDraft,
  openPhotoAtCapacity,
  openFailedDraft,
  loseNextCreationResponse,
  openFileOverBrowserDraft,
} from '#tests/helpers/cloud_editor'
import { createSolidPngBytes, getXsrfHeader, sizedPng } from '#tests/helpers/zine_fixtures'
import {
  copyId,
  library as createLibrary,
  status as responseStatus,
} from '#tests/helpers/image_quota'
import { captureBrowserAnalytics } from '#tests/helpers/browser_analytics'
import { useFakeGoogleOAuth } from '#tests/helpers/fake_google_oauth'
import { inspectFanzineArchive } from '#tests/helpers/fanzine_inspect'
import { FREE_MAX_ASSET_BYTES_PER_USER, PRO_MAX_ASSET_BYTES_PER_USER } from '#values/zine_limits'

test.group('Cloud autosave recovery', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  // WebKit rejects the default cookie domain when it includes the test server port.
  group.each.setup(async ({ context }) => {
    // Keep requests in the browser so network interruptions reach the editor.
    await context.browserContext.route('**/sw.js*', (request) => request.abort())
    await context.browserContext.initiateSession({ domain: process.env.HOST })
  })
  group.each.teardown(() => limiter.clear(['memory']))

  test('continues a pending exit once the cloud confirms the latest edits', async (ctx) => {
    const { page, title, status } = await openSavedDraft(ctx)
    const release = Promise.withResolvers<void>()
    await page.route(
      '**/zines/*',
      async (request) => {
        await release.promise
        await request.continue()
      },
      { times: 1 }
    )
    try {
      await title.fill('Leaving after save')
      await title.press('Control+s')
      await page.assertText(status, 'Saving…')
      await page.getByRole('link', { name: 'Fanzines home', exact: true }).click()
      await page.assertVisible(page.getByRole('dialog', { name: 'Leave the editor?', exact: true }))
    } finally {
      release.resolve()
    }
    await page.assertPath(ctx.route('localized.home', { locale: 'en' }))
  })

  test('protects a selected photo while the browser is still reading it', async (ctx) => {
    const release = Promise.withResolvers<void>()
    await ctx.browserContext.exposeFunction('allowFileRead', () => release.promise)
    // Hold the browser's read of the selected file, leaving image decoding and insertion intact.
    await ctx.browserContext.addInitScript(`
      const read = File.prototype.arrayBuffer
      File.prototype.arrayBuffer = async function () {
        await globalThis.allowFileRead()
        return read.call(this)
      }
    `)
    const { page, status } = await openSavedDraft(ctx)
    try {
      await page
        .getByTestId('image-file-input')
        .setInputFiles(app.makePath('tests/fixtures/blue-600x300.png'))
      await page.assertText(status, 'Only in this tab')
      await page.getByRole('link', { name: 'Fanzines home', exact: true }).click()
      const dialog = page.getByRole('dialog', { name: 'Leave the editor?', exact: true })
      await dialog.getByRole('button', { name: 'Download .fanzine backup', exact: true }).click()
      await page.assertTextContains(dialog.getByRole('status'), 'Wait for the images to load')
      await dialog.getByRole('button', { name: 'Stay', exact: true }).click()
    } finally {
      release.resolve()
    }
    await page.assertVisible(page.getByText('blue-600x300.png', { exact: true }))
  })

  test('leaves a fully saved cloud fanzine directly after an editable download', async (ctx) => {
    const { page } = await openSavedDraft(ctx)
    await saveFile(page)
    await page.getByRole('link', { name: 'Fanzines home', exact: true }).click()
    await page.assertPath(ctx.route('localized.home', { locale: 'en' }))
  })

  test('rejects a recovery download with text that cannot reopen', async (ctx) => {
    const { page, status } = await openFailedDraft(ctx)
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    const text = page.getByLabel('Edit the zine text', { exact: true })
    await text.fill('Line\n'.repeat(300))
    const downloads: string[] = []
    page.on('download', (file) => downloads.push(file.suggestedFilename()))
    await page.getByRole('button', { name: 'Download .fanzine backup', exact: true }).click()
    await page.assertVisible(
      page.getByText(
        'This copy couldn’t reopen. Check the text and page content, then try again.',
        { exact: true }
      )
    )
    await page.assertText(status, 'Save failed')
    ctx.assert.isEmpty(downloads)
  })

  test('downloads an editable copy after a failed phone autosave', async (ctx) => {
    const { page, status, title } = await openSavedDraft(ctx)
    await page.setViewportSize({ width: 390, height: 844 })
    const connection = Promise.withResolvers<void>()
    await page.route(
      '**/zines/*',
      async (request) => {
        await connection.promise
        await request.abort('connectionfailed')
      },
      { times: 1 }
    )
    await page.getByRole('button', { name: '+ Text', exact: true }).click()
    const text = page.getByLabel('Edit the zine text', { exact: true })
    await text.fill('Offline artwork')
    await text.press('Control+Enter')
    await page.assertVisible(page.getByRole('status').filter({ hasText: 'Only in this tab' }))
    await page.assertText(status, 'Saving…')
    connection.resolve()
    await page.assertText(status, 'Save failed')
    await page.assertVisible(page.getByRole('status').filter({ hasText: 'Autosave paused' }))
    await page.setViewportSize({ width: 1280, height: 800 })
    await title.fill('Edited after failure')
    await page.setViewportSize({ width: 320, height: 568 })
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download .fanzine backup', exact: true }).click(),
    ])
    const archive = inspectFanzineArchive(await download.path())
    ctx.assert.equal(archive.manifest.title, 'Edited after failure')
    ctx.assert.include(JSON.stringify(archive.document.pages), 'Offline artwork')
    await page.assertText(status, 'Save failed')
  })

  test('retries the latest edits on a phone and resumes automatic saves', async (ctx) => {
    const { page, title, status } = await openFailedDraft(ctx)
    await title.fill('Edited after failure')
    await page.setViewportSize({ width: 320, height: 568 })
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await page.assertDisabled(page.getByRole('menuitem', { name: 'Save to cloud', exact: true }))
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Retry cloud save', exact: true }).click()
    await page.assertText(status, 'Saved')
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.reload()
    await page.assertInputValue(title, 'Edited after failure')
    await title.fill('Next change')
    await page.assertText(status, 'Only in this tab')
    await page.assertText(status, 'Saved')
    await page.reload()
    await page.assertInputValue(title, 'Next change')
  })

  test('keeps unsaved changes when canceling an in-app link', async (ctx) => {
    const { page, title, editorPath } = await openFailedDraft(ctx)
    await page.getByRole('link', { name: 'Fanzines home', exact: true }).click()
    await page.getByRole('button', { name: 'Stay', exact: true }).click()
    await page.assertPath(editorPath)
    await page.assertInputValue(title, 'Keep this title')
  })

  test('preserves both history directions when canceling Back and Forward', async (ctx) => {
    const { page, title, editorPath, status } = await openSavedDraft(ctx)
    const home = ctx.route('localized.home', { locale: 'en' })
    await page.getByRole('link', { name: 'Fanzines home', exact: true }).click()
    await page.assertPath(home)
    await page.goBack()
    await page.assertInputValue(title, 'Saved draft')
    await page.route('**/zines/*', (request) => request.abort('connectionfailed'), { times: 1 })
    await title.fill('Keep this title')
    await title.press('Control+s')
    await page.assertText(status, 'Save failed')
    await page.goBack()
    await page.getByRole('button', { name: 'Stay', exact: true }).click()
    await page.assertPath(editorPath)
    await page.assertInputValue(title, 'Keep this title')
    await page.goForward()
    await page.getByRole('button', { name: 'Stay', exact: true }).click()
    await page.assertPath(editorPath)
    await page.assertInputValue(title, 'Keep this title')
    await page.getByRole('button', { name: 'Retry cloud save', exact: true }).click()
    await page.assertText(status, 'Saved')
    await page.goForward()
    await page.assertPath(home)
  })

  test('warns before reloading a draft after a save failure', async (ctx) => {
    const { page, title } = await openFailedDraft(ctx)
    const warnings: string[] = []
    page.on('dialog', (dialog) => {
      warnings.push(dialog.type())
      return dialog.accept()
    })
    await page.reload()
    await page.assertInputValue(title, 'Saved draft')
    ctx.assert.deepEqual(warnings, ['beforeunload'])
  })

  test('protects typed text before the canvas editor loses focus', async (ctx) => {
    useFakeDisk()
    const { page, status, editorPath } = await openSavedDraft(ctx)
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    const text = page.getByLabel('Edit the zine text', { exact: true })
    await text.fill('Original text')
    await text.press('Control+Enter')
    await page.assertText(status, 'Only in this tab')
    await page.assertText(status, 'Saved')
    await page.keyboard.press('Enter')
    await text.fill('Still typing')
    await page.assertText(status, 'Only in this tab')
    await page.goBack()
    await page.getByRole('button', { name: 'Stay', exact: true }).click()
    await page.assertPath(editorPath)
    await page.keyboard.press('Enter')
    await page.assertInputValue(text, 'Still typing')
  })

  test('blocks edits until an outgoing visit finishes and unlocks after network failure', async (ctx) => {
    const { page, title } = await openSavedDraft(ctx)
    const home = ctx.route('localized.home', { locale: 'en' })
    const started = Promise.withResolvers<void>()
    const release = Promise.withResolvers<void>()
    await page.route(
      (url) => url.pathname === home,
      async (request) => {
        started.resolve()
        await release.promise
        await request.abort('connectionfailed')
      },
      { times: 1 }
    )
    await page.getByRole('link', { name: 'Fanzines home', exact: true }).click()
    await started.promise
    await title.focus()
    await page.keyboard.type('Should be blocked')
    await page.assertInputValue(title, 'Saved draft')
    release.resolve()
    await page.assertVisible(
      page.getByText('Could not open the page. Your draft is still open.', { exact: true })
    )
    await title.click()
    await title.fill('Editable again')
    await page.assertInputValue(title, 'Editable again')
    await title.press('Control+s')
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
  })

  test('persists edits made while an earlier save is in flight', async (ctx) => {
    const { page, title, status } = await openSavedDraft(ctx)
    const release = Promise.withResolvers<void>()
    await page.route(
      '**/zines/*',
      async (request) => {
        await release.promise
        await request.continue()
      },
      { times: 1 }
    )
    await title.fill('First edit')
    await title.press('Control+s')
    await page.assertText(status, 'Saving…')
    await title.fill('Edited during save')
    release.resolve()
    await page.assertText(status, 'Saved')
    await page.reload()
    await page.assertInputValue(title, 'Edited during save')
  })

  test('saves a dropped HEIC as a JPEG and restores the photo from the cloud', async (ctx) => {
    useFakeDisk()
    const { page, status } = await openSavedDraft(ctx)
    const uploaded = page.waitForResponse('**/zine-assets')
    await page
      .getByTestId('active-page')
      .drop({ files: app.makePath('tests/fixtures/blue-600x300.heic') })
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    const response = await uploaded
    const { data } = await response.json()
    ctx.assert.equal(data.mimeType, 'image/jpeg')
    await page.assertText(status, 'Saved')
    await page.reload()
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    await page.getByTestId('active-page').click()
    await page.assertVisible(page.getByText('blue-600x300.heic', { exact: true }))
  })

  test('finishes saving when a queued local image is deleted during upload', async (ctx) => {
    useFakeDisk()
    const { page, status } = await openSavedDraft(ctx)
    const release = Promise.withResolvers<void>()
    const started = Promise.withResolvers<void>()
    await page.route(
      '**/zine-assets',
      async (request) => {
        started.resolve()
        await release.promise
        await request.continue()
      },
      { times: 1 }
    )
    const [picker] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: 'Image', exact: true }).click(),
    ])
    const image = app.makePath('tests/fixtures/blue-600x300.png')
    await picker.setFiles([image, image])
    await page.assertVisible(page.getByText('2 of 8 pages', { exact: true }))
    await started.promise
    await page.keyboard.press('Delete')
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    release.resolve()
    await page.assertText(status, 'Saved')
    await page.reload()
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
  })

  test('retries a lost first save on the same cloud fanzine with the latest edits', async ({
    browserContext,
    visit,
    route,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const title = page.getByLabel('Fanzine title', { exact: true })
    const status = page.getByTestId('cloud-save-status')
    await page.getByRole('button', { name: 'Work in a file only', exact: true }).click()
    await title.fill('First edition')
    await page
      .getByTestId('image-file-input')
      .setInputFiles(app.makePath('tests/fixtures/blue-600x300.png'))
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    const release = Promise.withResolvers<void>()
    await page.route(
      '**/zine-assets',
      async (request) => {
        await release.promise
        await request.continue()
      },
      { times: 1 }
    )
    await loseNextCreationResponse(page)
    try {
      await Promise.all([page.waitForRequest('**/zine-assets'), saveToCloud(page)])
      await title.fill('Revised edition')
      await page.assertText(status, 'Saving…')
    } finally {
      release.resolve()
    }
    await page.assertText(status, 'Save failed')
    await page.assertVisible(
      page.getByRole('button', { name: 'Download .fanzine backup', exact: true })
    )
    await page.getByTestId('page-tile-p1').click()
    await page.getByTestId('image-file-input').setInputFiles({
      name: 'second.png',
      mimeType: 'image/png',
      buffer: createSolidPngBytes(34, 96, 182),
    })
    await page.assertVisible(page.getByText('2 of 8 pages', { exact: true }))
    await page.getByRole('button', { name: 'Retry cloud save', exact: true }).click()
    await page.assertText(status, 'Saved')
    await page.reload()
    await page.assertInputValue(title, 'Revised edition')
    await page.assertVisible(page.getByText('2 of 8 pages', { exact: true }))

    const library = await visit(route('localized.zines.index', { locale: 'en' }))
    await library.assertVisible(
      library.getByRole('heading', { name: 'Revised edition', exact: true })
    )
    await library.assertNotExists(
      library.getByRole('heading', { name: 'First edition', exact: true })
    )
  })

  test('keeps the first save in the editor when the session switches accounts', async ({
    browserContext,
    visit,
    route,
  }) => {
    useFakeDisk()
    useFakeGoogleOAuth()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const title = page.getByLabel('Fanzine title', { exact: true })
    await page.getByRole('button', { name: 'Work in a file only', exact: true }).click()
    await title.fill('Private photo')
    await page
      .getByTestId('image-file-input')
      .setInputFiles(app.makePath('tests/fixtures/blue-600x300.png'))
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))

    // Rotate the real session cookie without navigating or refreshing the stale editor.
    await browserContext.request.delete(urlFor.delete('sessions.destroy').url, {
      headers: await getXsrfHeader(browserContext),
      maxRedirects: 0,
    })
    await browserContext.request.get(route('social_auth.callback', { provider: 'google' }), {
      maxRedirects: 0,
    })

    await saveToCloud(page)
    await page.assertText(
      page.getByTestId('cloud-save-status'),
      'Sign back in to the original account to retry.'
    )
    await page.assertInputValue(title, 'Private photo')
    await page.assertVisible(page.getByRole('button', { name: 'Retry cloud save', exact: true }))
    await page.assertVisible(
      page.getByRole('button', { name: 'Download .fanzine backup', exact: true })
    )
    const library = await visit(route('localized.zines.index', { locale: 'en' }))
    await library.assertVisible(library.getByText('No saved fanzines yet', { exact: true }))
  })

  test('ignores a late {write} after replacing the project with a template')
    .with([
      { write: 'copy response', followUp: false },
      { write: 'copy follow-up', followUp: true },
    ])
    .run(async (ctx, { followUp }) => {
      useFakeDisk()
      const { page, title, status } = await openSavedDraft(ctx)
      const release = Promise.withResolvers<void>()
      const delayed = followUp ? '**/zines/*' : '**/zines'
      if (followUp) {
        await loseNextCreationResponse(page)
      }
      await page.route(
        delayed,
        async (request) => {
          const response = await request.fetch()
          await release.promise
          await request.fulfill({ response })
        },
        { times: 1 }
      )

      try {
        await page.getByTestId('editor-file-menu').click()
        const started = page.waitForRequest(delayed)
        await page.getByRole('menuitem', { name: 'Save as new copy', exact: true }).click()
        if (followUp) {
          await page.assertText(status, 'Save failed')
          await title.fill('Later changes')
          await page.getByRole('button', { name: 'Retry copy', exact: true }).click()
        }
        await started
        await page.assertText(status, 'Saving…')
        await page.getByRole('button', { name: 'Templates', exact: true }).click()
        await page.getByRole('button', { name: 'Start with Photo zine', exact: true }).click()
        await page.getByRole('button', { name: 'Discard changes and start', exact: true }).click()
        await title.fill('Independent template')
        const created = page.waitForResponse(delayed)
        release.resolve()
        const response = await created
        await response.finished()
        await page.assertPath(ctx.route('localized.editor', { locale: 'en' }))
        await page.assertText(status, 'Only in this tab')
        await page.assertInputValue(title, 'Independent template')
      } finally {
        release.resolve()
      }
    })

  test('counts two intentional copies once each after a lost copy response', async (ctx) => {
    useFakeDisk()
    const { page, title, status } = await openSavedDraft(ctx)
    const menu = page.getByTestId('editor-file-menu')
    const copy = page.getByRole('menuitem', { name: 'Save as new copy', exact: true })
    await loseNextCreationResponse(page)
    await menu.click()
    await copy.click()
    await page.assertText(status, 'Save failed')
    await title.fill('Another edition')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: 'Retry copy', exact: true }).click()
    await page.assertText(status, 'Saved')
    const first = page.url()

    await page.setViewportSize({ width: 1440, height: 900 })
    await menu.click()
    await copy.click()
    await page.waitForURL((url) => url.href !== first)
    await page.assertText(status, 'Saved')
    const library = await ctx.visit(ctx.route('localized.zines.index', { locale: 'en' }))
    await library.assertElementsCount(
      library.getByRole('heading', { name: 'Another edition', exact: true }),
      2
    )
    await library.assertElementsCount(
      library.getByRole('heading', { name: 'Saved draft', exact: true }),
      1
    )
  })

  test('keeps a failed file save independent of the previous project on retry', async ({
    browserContext,
    visit,
    route,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const title = page.getByLabel('Fanzine title', { exact: true })
    await recoverAccountDraft(page)
    await openFileOverBrowserDraft(page)
    await loseNextCreationResponse(page)
    await saveToCloud(page)
    await page.assertText(page.getByTestId('cloud-save-status'), 'Save failed')
    await page.assertDisabled(page.getByRole('button', { name: 'Undo', exact: true }))
    await page.assertInputValue(title, 'From file')
    await page.getByRole('button', { name: 'Retry cloud save', exact: true }).click()
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    const library = await visit(route('localized.zines.index', { locale: 'en' }))
    await library.assertNotExists(
      library.getByRole('heading', { name: 'First project', exact: true })
    )
    await library.assertElementsCount(
      library.getByRole('heading', { name: 'From file', exact: true }),
      1
    )
  })

  test('keeps a browser draft separate when an opened file is saved to the cloud', async ({
    browserContext,
    visit,
    route,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    await recoverAccountDraft(page)
    await openFileOverBrowserDraft(page)
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await page.getByLabel('Fanzine title', { exact: true }).fill('Edited file')
    await saveToCloud(page)
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    await page.assertNotExists(page.getByTestId('local-save-status'))
    const reopened = await visit(route('localized.editor', { locale: 'en' }))
    await recoverBrowserDraft(reopened)
  })

  test('claims the pending photo when a conflict is saved as a new copy', async (ctx) => {
    useFakeDisk()
    const { page, editorPath } = await openSavedDraft(ctx)
    const other = await ctx.visit(editorPath)
    const title = other.getByLabel('Fanzine title', { exact: true })
    await title.fill('Changed elsewhere')
    await title.press('Control+s')
    await other.assertText(other.getByTestId('cloud-save-status'), 'Saved')

    await page
      .getByTestId('image-file-input')
      .setInputFiles(app.makePath('tests/fixtures/blue-600x300.png'))
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    await page.keyboard.press('Control+s')
    await page.getByRole('button', { name: 'Save my edits as a copy', exact: true }).click()
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    const library = await ctx.visit(ctx.route('localized.zines.index', { locale: 'en' }))
    const copy = library.getByRole('article').filter({ hasText: 'Saved draft' })
    await library.assertVisible(copy.getByText('Images ·', { exact: false }))
    await copy.getByRole('button', { name: 'More options', exact: true, expanded: false }).click()
    await library.getByRole('menuitem', { name: 'Delete', exact: true }).click()
    await library.getByRole('button', { name: 'Delete fanzine', exact: true }).click()
    await library.assertTextContains(
      library.getByRole('meter', { name: 'Image storage', exact: true }),
      '0B / 50MB'
    )
  })

  test('updates the original after a copy exceeds image storage', async (ctx) => {
    useFakeDisk()
    const owner = await createLibrary()
    const { id, bytes } = await owner.createImageDraft()
    await seedAssetsSummingToBytes(owner.user, FREE_MAX_ASSET_BYTES_PER_USER - bytes)
    await ctx.browserContext.loginAs(owner.user)
    const page = await ctx.visit(ctx.route('localized.zines.edit', { locale: 'en', id }))
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    const original = page.url()
    await page.getByTestId('editor-file-menu').click()
    await page.getByRole('menuitem', { name: 'Save as new copy', exact: true }).click()
    await page.assertVisible(
      page.getByRole('status').filter({ hasText: 'Cloud copy · Image storage full' })
    )
    const title = page.getByTestId('editor-title-input')
    await title.fill('Updated original')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: 'More options', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Save to original', exact: true }).click()
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    await page.reload()
    await page.assertUrl(original)
    await page.assertInputValue(title, 'Updated original')
  })

  test('keeps conflict edits and original image downloadable at capacity', async ({
    assert,
    browserContext,
    route,
    visit,
  }) => {
    useFakeDisk()
    const owner = await createLibrary()
    const photo = sizedPng(2)
    const source = await owner.createImageDraft(photo)
    await seedAssetsSummingToBytes(owner.user, 48 * 1024 * 1024)
    await browserContext.loginAs(owner.user)
    const page = await visit(route('localized.zines.edit', { locale: 'en', id: source.id }))
    await page.setViewportSize({ width: 1280, height: 800 })
    const title = page.getByTestId('editor-title-input')
    const status = page.getByTestId('cloud-save-status')
    await page.assertText(status, 'Saved')
    assert.equal(await responseStatus(owner.save(source.hash, source.id)), 200)
    await title.fill('Unsent edition')
    await title.press('Control+s')
    await page.getByRole('button', { name: 'Save my edits as a copy', exact: true }).click()
    await page.assertTextContains(status, 'Image storage full')
    await page.setViewportSize({ width: 844, height: 390 })
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download .fanzine backup', exact: true }).click(),
    ])
    const backup = inspectFanzineArchive(await download.path())
    assert.equal(backup.manifest.title, 'Unsent edition')
    assert.deepEqual(backup.assetPaths, [`assets/${source.hash}.png`])
    assert.isTrue(backup.allHashesValid)
  })

  test('retries a conflict copy after deleting the original to free space', async ({
    assert,
    browserContext,
    route,
    visit,
  }) => {
    useFakeDisk()
    const owner = await createLibrary()
    const photo = sizedPng(2)
    const source = await owner.createImageDraft(photo)
    await seedAssetsSummingToBytes(owner.user, 47 * 1024 * 1024)
    await browserContext.loginAs(owner.user)
    const page = await visit(route('localized.zines.edit', { locale: 'en', id: source.id }))
    await page.setViewportSize({ width: 1280, height: 800 })
    const title = page.getByTestId('editor-title-input')
    const status = page.getByTestId('cloud-save-status')
    await page.assertText(status, 'Saved')
    assert.equal(await responseStatus(owner.save(source.hash, source.id)), 200)
    await page.getByTestId('page-tile-p1').click()
    await page.getByTestId('image-file-input').setInputFiles({
      name: 'new.png',
      mimeType: 'image/png',
      buffer: sizedPng(1),
    })
    await page.assertVisible(page.getByText('2 of 8 pages', { exact: true }))
    await title.press('Control+s')
    await page.getByRole('button', { name: 'Save my edits as a copy', exact: true }).click()
    await page.assertTextContains(status, 'Image storage full')
    const [list] = await Promise.all([
      page.waitForEvent('popup'),
      page.getByRole('link', { name: 'Manage storage', exact: true }).click(),
    ])
    await list
      .getByTestId(`zine-card-${source.id}`)
      .getByRole('button', { name: 'More options', exact: true, expanded: false })
      .click()
    await list.getByRole('menuitem', { name: 'Delete', exact: true }).click()
    await list.getByRole('button', { name: 'Delete fanzine', exact: true }).click()
    await list.getByText('48MB / 50MB', { exact: true }).waitFor()
    await list.close()
    const retry = page.getByRole('button', { name: 'Retry copy', exact: true })
    await title.fill('Final edition')
    await retry.click()
    await page.assertText(status, 'Saved')
    const dashboard = await visit(route('localized.zines.index', { locale: 'en' }))
    await dashboard.assertElementsCount(dashboard.getByRole('article'), 1)
    await dashboard.assertVisible(
      dashboard.getByRole('heading', { name: 'Final edition', exact: true })
    )
    await dashboard.assertTextContains(
      dashboard.getByRole('meter', { name: 'Image storage', exact: true }),
      '50MB / 50MB'
    )
    const id = copyId(await owner.quota(), source.id)
    await page.assertPath(route('localized.zines.edit', { locale: 'en', id }))
    const loaded = page.waitForResponse(
      route('zine_draft_assets.show', { zine_id: id, sha256: source.hash })
    )
    await page.reload()
    await page.assertInputValue(title, 'Final edition')
    const response = await loaded
    assert.deepEqual(await response.body(), photo)
  })

  test('retries a failed conflict copy without overwriting the newer original', async ({
    visit,
    route,
    browserContext,
  }) => {
    useFakeDisk()
    const user = await UserFactory.create()
    await seedDraftZinesForUser(user, 1)
    await browserContext.loginAs(user)
    const library = route('localized.zines.index', { locale: 'en' })
    const page = await visit(library)
    await page.setViewportSize({ width: 1280, height: 800 })
    const link = page
      .getByRole('heading', { name: 'Seeded Zine #1', exact: true })
      .getByRole('link')
    const other = await visit(library)
    await other.setViewportSize({ width: 1280, height: 800 })
    await link.click()
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    await other
      .getByRole('heading', { name: 'Seeded Zine #1', exact: true })
      .getByRole('link')
      .click()
    const otherTitle = other.getByTestId('editor-title-input')
    await otherTitle.fill('Newer original')
    await otherTitle.press('Control+s')
    await other.assertText(other.getByTestId('cloud-save-status'), 'Saved')
    const title = page.getByTestId('editor-title-input')
    await title.fill('Separate copy')
    await title.press('Control+s')
    await loseNextCreationResponse(page)
    await page.getByRole('button', { name: 'Save my edits as a copy', exact: true }).click()
    await page.assertText(page.getByTestId('cloud-save-status'), 'Save failed')
    await title.fill('Revised separate copy')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: 'Retry copy', exact: true }).click()
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    await page.getByTestId('editor-file-menu').click()
    await page.getByRole('menuitem', { name: 'My fanzines', exact: true }).click()
    await page.assertVisible(page.getByRole('heading', { name: 'Newer original', exact: true }))
    await page.assertVisible(
      page.getByRole('heading', { name: 'Revised separate copy', exact: true })
    )
    await page.assertElementsCount(page.getByRole('article'), 2)
  })

  test('does not replay a failed sign-in draft after retry succeeds', async ({ visit, route }) => {
    useFakeDisk()
    useFakeGoogleOAuth()
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    await page.getByLabel('Edit the zine text', { exact: true }).fill('Sign-in draft')
    await page.route('**/zines', (request) => request.abort('connectionfailed'), { times: 1 })
    await saveToCloud(page, 'Sign in to save to cloud')
    await page.assertVisible(page.getByText('Download a backup before leaving.', { exact: true }))
    await page.assertNotExists(page.getByTestId('local-save-status'))
    await page.getByRole('button', { name: 'Retry cloud save', exact: true }).click()
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    const fresh = await visit(route('localized.editor', { locale: 'en' }))
    await fresh.setViewportSize({ width: 1440, height: 900 })
    await fresh.assertVisible(fresh.getByText('0 of 8 pages', { exact: true }))
    await fresh.getByTestId('editor-title-input').fill('Fresh draft')
    await saveToCloud(fresh)
    await fresh.assertText(fresh.getByTestId('cloud-save-status'), 'Saved')
    await fresh.getByTestId('editor-file-menu').click()
    await fresh.getByRole('menuitem', { name: 'My fanzines', exact: true }).click()
    await fresh.assertVisible(fresh.getByRole('heading', { name: 'Fresh draft', exact: true }))
    await fresh
      .getByRole('heading', { name: 'Untitled fanzine', exact: true })
      .getByRole('link')
      .click()
    await fresh.getByTestId('active-page').dblclick({ position: { x: 180, y: 125 } })
    await fresh.assertInputValue(
      fresh.getByLabel('Edit the zine text', { exact: true }),
      'Sign-in draft'
    )
  })

  test('offers storage management without upselling Pro after an image quota failure', async ({
    visit,
    route,
    browserContext,
  }) => {
    const user = await UserFactory.create()
    await grantProAnnual(user)
    await seedDraftZinesForUser(user, 1)
    await seedAssetsSummingToBytes(user, PRO_MAX_ASSET_BYTES_PER_USER)
    await browserContext.loginAs(user)
    const page = await visit(route('localized.zines.index', { locale: 'en' }))
    await page.setViewportSize({ width: 320, height: 568 })
    await page
      .getByRole('heading', { name: 'Seeded Zine #1', exact: true })
      .getByRole('link')
      .click()
    const [picker] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: '+ Photo', exact: true }).click(),
    ])
    await picker.setFiles(app.makePath('tests/fixtures/blue-600x300.png'))
    await page.assertVisible(
      page.getByRole('status').filter({ hasText: 'Cloud · Image storage full' })
    )
    await page.assertVisible(page.getByText('Download a backup before leaving.', { exact: true }))
    await page.assertNotExists(page.getByTestId('local-save-status'))
    await page.assertVisible(page.getByRole('link', { name: 'Manage storage', exact: true }))
    await page.assertNotExists(page.getByRole('link', { name: 'Upgrade to Pro', exact: true }))
  })

  test('reports cloud save HTTP 500 exceptions without leaking response content', async (ctx) => {
    const { events, received } = await captureBrowserAnalytics(ctx.browserContext)
    const { page, title, status } = await openSavedDraft(ctx)
    events.length = 0

    await page.route(
      '**/zines/*',
      async (route) => {
        if (route.request().method() !== 'PATCH') return route.continue()
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'sensitive-backend-detail' }),
        })
      },
      { times: 1 }
    )

    await title.fill('Triggers server error')
    await title.press('Control+s')
    await page.assertText(status, 'Save failed')

    const failed = await received('zine_cloud_save_failed')
    ctx.assert.equal(failed.mode, 'manual')
    ctx.assert.equal(failed.reason, 'other')

    const exception = await received('$exception')
    ctx.assert.equal(exception.error_source, 'cloud_save')
    ctx.assert.equal(exception.mode, 'manual')
    ctx.assert.equal(exception.status_code, 500)
    ctx.assert.equal(exception.resource, 'drafts')
    ctx.assert.notInclude(JSON.stringify(exception), 'sensitive-backend-detail')
  })

  test('saves a new text-only copy beyond ten fanzines with full image storage', async ({
    visit,
    route,
    browserContext,
  }) => {
    useFakeDisk()
    const user = await UserFactory.create()
    await seedDraftZinesForUser(user, 10)
    await seedAssetsSummingToBytes(user, FREE_MAX_ASSET_BYTES_PER_USER)
    await browserContext.loginAs(user)
    const library = route('localized.zines.index', { locale: 'en' })
    const page = await visit(library)
    await page
      .getByRole('heading', { name: 'Seeded Zine #10', exact: true })
      .getByRole('link')
      .click()
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    const original = page.url()
    await page.getByTestId('editor-file-menu').click()
    await page.getByRole('menuitem', { name: 'Save as new copy', exact: true }).click()
    await page.waitForURL((url) => url.href !== original)
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    const shelf = await visit(library)
    await shelf.assertVisible(shelf.getByText('Fanzines (11)', { exact: true }))
  })

  test('skips client exceptions on a cloud save version conflict', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    useFakeDisk()
    const { events, received } = await captureBrowserAnalytics(browserContext)
    const user = await UserFactory.create()
    await seedDraftZinesForUser(user, 1)
    await browserContext.loginAs(user)
    const library = route('localized.zines.index', { locale: 'en' })
    const page = await visit(library)
    await page.setViewportSize({ width: 1280, height: 800 })
    const other = await visit(library)
    await other.setViewportSize({ width: 1280, height: 800 })

    await page
      .getByRole('heading', { name: 'Seeded Zine #1', exact: true })
      .getByRole('link')
      .click()
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    await other
      .getByRole('heading', { name: 'Seeded Zine #1', exact: true })
      .getByRole('link')
      .click()
    const otherTitle = other.getByTestId('editor-title-input')
    await otherTitle.fill('Newer version')
    await otherTitle.press('Control+s')
    await other.assertText(other.getByTestId('cloud-save-status'), 'Saved')
    events.length = 0

    const title = page.getByTestId('editor-title-input')
    await title.fill('Stale tab edit')
    await title.press('Control+s')
    await page.assertVisible(
      page.getByRole('button', { name: 'Save my edits as a copy', exact: true })
    )

    const failed = await received('zine_cloud_save_failed')
    assert.equal(failed.reason, 'conflict')
    assert.lengthOf(
      events.filter((item) => item.event === '$exception'),
      0
    )
  })

  test('renders the editor immediately while a Google sign-in handoff uploads images', async ({
    visit,
    route,
    db,
  }) => {
    useFakeDisk()
    useFakeGoogleOAuth()
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const title = page.getByLabel('Fanzine title', { exact: true })
    await title.fill('Photo handoff')
    await page
      .getByTestId('image-file-input')
      .setInputFiles(app.makePath('tests/fixtures/blue-600x300.png'))
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')

    const assetStarted = Promise.withResolvers<void>()
    const releaseAsset = Promise.withResolvers<void>()
    const createStarted = Promise.withResolvers<void>()
    const releaseCreate = Promise.withResolvers<void>()

    await page.route(
      '**/zine-assets',
      async (request) => {
        if (request.request().method() !== 'POST') return request.continue()
        assetStarted.resolve()
        await releaseAsset.promise
        await request.continue().catch(() => {})
      },
      { times: 1 }
    )
    await page.route(
      '**/zines',
      async (request) => {
        if (request.request().method() !== 'POST') return request.continue()
        createStarted.resolve()
        await releaseCreate.promise
        await request.continue().catch(() => {})
      },
      { times: 1 }
    )

    try {
      await saveToCloud(page, 'Sign in to save to cloud')
      await assetStarted.promise

      await page.assertNotVisible(page.getByText('Loading editor...', { exact: true }))
      await page.assertInputValue(title, 'Photo handoff')
      await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
      await page.assertText(page.getByTestId('cloud-save-status'), 'Saving…')
      await page.assertNotExists(page.getByTestId('local-save-status'))

      releaseAsset.resolve()
      await createStarted.promise
      await title.fill('Edited during handoff')
      releaseCreate.resolve()

      await page.assertPathMatches(/^\/en\/zines\/\d+\/edit$/)
      await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
      await db.assertCount('zines', 1)

      await page.reload()
      await page.assertInputValue(title, 'Edited during handoff')
      await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    } finally {
      releaseAsset.resolve()
      releaseCreate.resolve()
    }
  })

  test('opens the share dialog once a publish sign-in handoff finishes saving', async ({
    visit,
    route,
    db,
  }) => {
    useFakeDisk()
    useFakeGoogleOAuth()
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    await page.getByLabel('Edit the zine text', { exact: true }).fill('Share after save')

    const createStarted = Promise.withResolvers<void>()
    const releaseCreate = Promise.withResolvers<void>()
    await page.route(
      '**/zines',
      async (request) => {
        if (request.request().method() !== 'POST') return request.continue()
        createStarted.resolve()
        await releaseCreate.promise
        await request.continue().catch(() => {})
      },
      { times: 1 }
    )

    try {
      await page.getByTestId('editor-file-menu').click()
      await page.getByRole('menuitem', { name: 'Share', exact: true }).click()
      await page.getByRole('button', { name: 'Sign in to save and share', exact: true }).click()
      await createStarted.promise

      await page.assertNotVisible(page.getByText('Loading editor...', { exact: true }))
      await page.assertText(page.getByTestId('cloud-save-status'), 'Saving…')
      await page.assertNotExists(
        page.getByRole('dialog', { name: 'Share digital fanzine', exact: true })
      )

      await page.getByRole('button', { name: 'Text', exact: true }).click()
      const text = page.getByLabel('Edit the zine text', { exact: true })
      await text.fill('Still typing')
      releaseCreate.resolve()

      await page.assertText(page.getByTestId('cloud-save-status'), 'Only in this tab')
      await page.assertNotExists(page.getByTestId('publish-zine-btn'))
      await text.press('Control+Enter')
      await page.assertPathMatches(/^\/en\/zines\/\d+\/edit$/)
      await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
      await page.assertVisible(
        page.getByRole('dialog', { name: 'Share digital fanzine', exact: true })
      )
      await db.assertCount('zines', 1)
    } finally {
      releaseCreate.resolve()
    }
  })

  test('tracks share-initiated cloud saves with mode "share" without showing a save toast', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    useFakeDisk()
    const { events, received } = await captureBrowserAnalytics(browserContext)
    const user = await UserFactory.create()
    await browserContext.loginAs(user)

    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    await page.getByLabel('Edit the zine text', { exact: true }).fill('Ready to share')
    events.length = 0

    await page.getByTestId('editor-share-btn').click()
    await page.getByRole('button', { name: 'Save and share', exact: true }).click()
    await page.assertVisible(
      page.getByRole('dialog', { name: 'Share digital fanzine', exact: true })
    )
    await page.assertNotExists(page.getByText('Cloud version created', { exact: true }))

    const requested = await received('zine_cloud_save_requested')
    const succeeded = await received('zine_cloud_save_succeeded')
    const opened = await received('zine_share_opened')
    assert.equal(requested.mode, 'share')
    assert.equal(succeeded.mode, 'share')
    assert.isTrue(succeeded.created)
    assert.isFalse(succeeded.handoff)
    assert.isFalse(opened.published)
  })

  test('tracks failed share-initiated cloud saves with mode "share"', async (ctx) => {
    useFakeDisk()
    const { assert, browserContext } = ctx
    const { events, received } = await captureBrowserAnalytics(browserContext)
    const page = await openPhotoAtCapacity(ctx)
    events.length = 0

    await page.getByTestId('editor-share-btn').click()
    await page.getByRole('button', { name: 'Save and share', exact: true }).click()
    await page.assertVisible(
      page.getByRole('status').filter({ hasText: 'Cloud · Image storage full' })
    )
    await page.assertNotExists(
      page.getByRole('dialog', { name: 'Share digital fanzine', exact: true })
    )

    const requested = await received('zine_cloud_save_requested')
    const failed = await received('zine_cloud_save_failed')
    assert.equal(requested.mode, 'share')
    assert.equal(failed.mode, 'share')
    assert.equal(failed.reason, 'quota')
    const quota = await received('quota_reached')
    assert.equal(quota.quota, 'images')
    assert.isFalse(events.some((item) => item.event === '$exception'))
    assert.isFalse(events.some((item) => item.event === 'zine_cloud_save_succeeded'))
  })

  test('saves a failed private edit before opening Share without showing a save toast', async (ctx) => {
    useFakeDisk()
    const { events, received } = await captureBrowserAnalytics(ctx.browserContext)
    const { page } = await openFailedDraft(ctx)
    await Promise.all([received('zine_cloud_save_requested'), received('zine_cloud_save_failed')])
    events.length = 0

    await page.getByTestId('editor-share-btn').click()
    await page.assertVisible(
      page.getByRole('dialog', { name: 'Share digital fanzine', exact: true })
    )
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    await page.getByTestId('publish-zine-btn').click()
    await page.getByRole('button', { name: 'Confirm publication', exact: true }).click()
    await page.assertVisible(page.getByTestId('share-link-box'))
    await page.assertNotExists(page.getByText('Cloud version updated', { exact: true }))

    const requested = await received('zine_cloud_save_requested')
    const succeeded = await received('zine_cloud_save_succeeded')
    ctx.assert.equal(requested.mode, 'share')
    ctx.assert.equal(succeeded.mode, 'share')
    ctx.assert.isFalse(succeeded.created)
    ctx.assert.isFalse(succeeded.handoff)
  })

  test('uploads multiple distinct zine images in parallel with bounded concurrency', async (ctx) => {
    useFakeDisk()
    const { page, status, title } = await openSavedDraft(ctx)
    let inFlight = 0
    let maxInFlight = 0
    let totalRequests = 0
    const firstWaveReached = Promise.withResolvers<void>()
    const releaseFirstWave = Promise.withResolvers<void>()

    await page.route('**/zine-assets', async (route) => {
      totalRequests += 1
      inFlight += 1
      maxInFlight = Math.max(maxInFlight, inFlight)
      if (inFlight === 4) firstWaveReached.resolve()

      const shouldHold = totalRequests <= 4
      if (shouldHold) await releaseFirstWave.promise
      try {
        const response = await route.fetch()
        await route.fulfill({ response })
      } finally {
        inFlight -= 1
      }
    })

    const [picker] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: 'Image', exact: true }).click(),
    ])
    const files = Array.from({ length: 6 }, (_, i) => ({
      name: `photo-${i + 1}.png`,
      mimeType: 'image/png',
      buffer: createSolidPngBytes(20 + i * 35, 60 + i * 25, 220 - i * 30),
    }))
    await picker.setFiles(files)
    await page.assertVisible(page.getByText('6 of 8 pages', { exact: true }))
    await title.press('Control+s')

    await firstWaveReached.promise
    releaseFirstWave.resolve()

    await page.assertText(status, 'Saved')
    ctx.assert.equal(totalRequests, 6)
    ctx.assert.equal(maxInFlight, 4)

    await page.reload()
    await page.assertVisible(page.getByText('6 of 8 pages', { exact: true }))
  })

  test('deduplicates identical SHA-256 images across pages into a single upload request', async (ctx) => {
    useFakeDisk()
    const { page, status, title } = await openSavedDraft(ctx)
    let uploadRequests = 0

    await page.route('**/zine-assets', async (route) => {
      uploadRequests += 1
      await route.continue()
    })

    const sharedBytes = createSolidPngBytes(12, 140, 210)
    const uniqueBytes = createSolidPngBytes(210, 45, 30)
    const [picker] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: 'Image', exact: true }).click(),
    ])
    await picker.setFiles([
      { name: 'copy-1.png', mimeType: 'image/png', buffer: sharedBytes },
      { name: 'copy-2.png', mimeType: 'image/png', buffer: sharedBytes },
      { name: 'unique.png', mimeType: 'image/png', buffer: uniqueBytes },
      { name: 'copy-3.png', mimeType: 'image/png', buffer: sharedBytes },
    ])
    await page.assertVisible(page.getByText('4 of 8 pages', { exact: true }))
    await title.press('Control+s')
    await page.assertText(status, 'Saved')

    ctx.assert.equal(uploadRequests, 2)

    await page.reload()
    await page.assertVisible(page.getByText('4 of 8 pages', { exact: true }))
  })

  test('skips already-uploaded images when retrying a partially failed save', async (ctx) => {
    useFakeDisk()
    const { page, status, title } = await openSavedDraft(ctx)
    let uploadRequests = 0

    await page.route('**/zine-assets', async (route) => {
      uploadRequests += 1
      if (uploadRequests === 2) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Transient upload error' }),
        })
        return
      }
      await route.continue()
    })

    const [picker] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: 'Image', exact: true }).click(),
    ])
    await picker.setFiles([
      { name: 'first.png', mimeType: 'image/png', buffer: createSolidPngBytes(10, 20, 30) },
      { name: 'second.png', mimeType: 'image/png', buffer: createSolidPngBytes(200, 100, 50) },
    ])
    await page.assertVisible(page.getByText('2 of 8 pages', { exact: true }))
    await title.press('Control+s')
    await page.assertText(status, 'Save failed')
    await page.assertVisible(page.getByRole('link', { name: 'Manage storage', exact: true }))
    await page.assertVisible(
      page.getByRole('button', { name: 'Download .fanzine backup', exact: true })
    )

    await page.getByRole('button', { name: 'Retry cloud save', exact: true }).click()
    await page.assertText(status, 'Saved')
    ctx.assert.equal(uploadRequests, 3)

    await page.reload()
    await page.assertVisible(page.getByText('2 of 8 pages', { exact: true }))
  })
})
