import {
  recoverAccountDraft,
  recoverBrowserDraft,
  seedBrowserDraft,
} from '#tests/helpers/local_drafts'
import { saveToCloud, downloadByShortcut } from '#tests/helpers/save_menu'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import limiter from '@adonisjs/limiter/services/main'
import { UserFactory } from '#database/factories/user_factory'
import { useFakeGoogleOAuth } from '#tests/helpers/fake_google_oauth'
import { openSavedDraft, openFileOverBrowserDraft } from '#tests/helpers/cloud_editor'
import { useFakeDisk } from '#tests/helpers/drive'
import {
  createMinimalFanzineArchiveBytes,
  inspectFanzineArchive,
} from '#tests/helpers/fanzine_inspect'
import { readAsGuest } from '#tests/helpers/publication'
import {
  createPhotoFanzine,
  createSolidPngBytes,
  setupPublishedZine,
} from '#tests/helpers/zine_fixtures'

test.group('Independent editor projects', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(async ({ context }) => {
    await context.browserContext.initiateSession({ domain: process.env.HOST })
    // Keep requests in the browser so Playwright can control connectivity.
    await context.browserContext.route('**/sw.js*', (request) => request.abort())
    return () => limiter.clear(['memory'])
  })

  test('opening a same-title file by {$self} keeps the edits in this tab')
    .with(['file picker', 'canvas drop', 'thumbnail drop', 'device launch'])
    .run(async ({ browserContext, visit, route, assert }, entry) => {
      const { author, zine } = await setupPublishedZine({ coverText: 'For readers' })
      await browserContext.loginAs(author)
      const editor = route('localized.zines.edit', { locale: 'en', id: zine.id })
      const bytes = createMinimalFanzineArchiveBytes({ title: zine.title, coverText: 'From disk' })
      const file = {
        name: 'other.fanzine',
        mimeType: 'application/vnd.fanzines+zip',
        buffer: Buffer.from(bytes),
      }
      const launch = Promise.withResolvers<void>()
      if (entry === 'device launch') {
        // The installed app receives file handles from the browser's Launch Queue API.
        let delivered = false
        await browserContext.exposeFunction('waitForLaunch', async () => {
          await launch.promise
          if (delivered) return false
          delivered = true
          return true
        })
        await browserContext.addInitScript(`
          Object.defineProperty(globalThis, 'launchQueue', {
            value: {
              async setConsumer(consumer) {
                if (!await globalThis.waitForLaunch()) return
                consumer({ files: [{ getFile: async () => new File(
                  [new Uint8Array(${JSON.stringify(bytes)})], 'other.fanzine',
                  { type: 'application/vnd.fanzines+zip' }
                ) }] })
              }
            }
          })
        `)
      }

      const page = await visit(editor)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
      if (entry === 'file picker') {
        await page.getByTestId('editor-file-menu').click()
        const [picker] = await Promise.all([
          page.waitForEvent('filechooser'),
          page.getByRole('menuitem', { name: 'Open .fanzine…', exact: true }).click(),
        ])
        await picker.setFiles(file)
      } else if (entry === 'device launch') {
        launch.resolve()
      } else {
        const target = entry === 'canvas drop' ? 'active-page' : 'page-tile-p1'
        await page.getByTestId(target).drop({ files: file })
      }

      await page.getByRole('button', { name: 'Open in this tab', exact: true }).click()
      await page.assertPath(route('localized.editor', { locale: 'en' }))
      await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
      await page.getByTestId('editor-title-input').fill('Edited on this device')
      const [copy] = await Promise.all([page.waitForEvent('download'), downloadByShortcut(page)])
      const opened = inspectFanzineArchive(await copy.path())
      assert.equal(opened.manifest.title, 'Edited on this device')
      assert.equal(opened.document.pages[0].elements[0].text, 'From disk')

      const original = await visit(editor)
      await original.assertInputValue(original.getByTestId('editor-title-input'), zine.title)
    })

  test('sharing a same-title file leaves the existing reader link on its published pages', async ({
    browserContext,
    visit,
    route,
    assert,
  }) => {
    useFakeDisk()
    const { author, zine, publication } = await setupPublishedZine({ coverText: 'For readers' })
    await browserContext.loginAs(author)
    const page = await visit(route('localized.zines.edit', { locale: 'en', id: zine.id }))
    await page.getByTestId('fanzine-file-input').setInputFiles({
      name: 'matching.fanzine',
      mimeType: 'application/zip',
      buffer: Buffer.from(
        createMinimalFanzineArchiveBytes({ title: zine.title, coverText: 'From disk' })
      ),
    })
    await page.getByRole('button', { name: 'Open in this tab', exact: true }).click()
    await page.getByTestId('editor-share-btn').click()
    await page.getByRole('button', { name: 'Save and share', exact: true }).click()
    await page.assertVisible(page.getByRole('button', { name: 'Publish link', exact: true }))
    const reader = await readAsGuest(
      route('published_zines.show', { publicId: publication.publicId })
    )
    assert.include(reader.document.pages[0].elements[0], { text: 'For readers' })
  })

  test('a starter preview uses its own title and print settings', async ({
    browserContext,
    visit,
    route,
  }) => {
    const { author, zine } = await setupPublishedZine({ guides: false })
    await browserContext.loginAs(author)
    const page = await visit(route('localized.zines.edit', { locale: 'en', id: zine.id }))
    await page.getByRole('button', { name: 'Templates', exact: true }).click()
    await page.getByRole('button', { name: 'Start with Photo zine', exact: true }).click()
    await page.getByRole('button', { name: 'Start new fanzine', exact: true }).click()
    await page.assertTitleContains('Online Zine Editor')
    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page.assertChecked(page.getByRole('switch', { name: 'Cut and fold guides', exact: true }))
  })

  test('saving a starter from the picker creates a new library entry', async (ctx) => {
    useFakeDisk()
    const { page, title, editorPath } = await openSavedDraft(ctx)
    await page.getByRole('button', { name: 'Templates', exact: true }).click()
    await page.getByRole('button', { name: 'Start with Photo zine', exact: true }).click()
    await page.getByRole('button', { name: 'Start new fanzine', exact: true }).click()
    await page.assertVisible(page.getByText('8 of 8 pages', { exact: true }))
    await title.fill('Photo book')
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    const library = await ctx.visit(ctx.route('localized.zines.index', { locale: 'en' }))
    await library
      .getByRole('heading', { name: 'Photo book', exact: true })
      .getByRole('link')
      .click()
    await library.assertVisible(library.getByText('8 of 8 pages', { exact: true }))
    await page.assertUrl(library.url())
    const original = await ctx.visit(editorPath)
    await original.assertInputValue(original.getByTestId('editor-title-input'), 'Saved draft')
    await original.assertVisible(original.getByText('1 of 8 pages', { exact: true }))
  })

  test('a starter link after leaving a cloud fanzine previews a separate project', async (ctx) => {
    const { page, editorPath, title } = await openSavedDraft(ctx)
    await page.getByRole('link', { name: 'Fanzines home', exact: true }).click()
    await page.getByRole('link', { name: 'Photo zine', exact: false }).click()
    await page.assertVisible(page.getByText('8 of 8 pages', { exact: true }))
    await page.assertDisabled(page.getByRole('button', { name: 'Undo', exact: true }))
    const library = await ctx.visit(ctx.route('localized.zines.index', { locale: 'en' }))
    await library.assertElementsCount(library.getByRole('article'), 1)
    await title.fill('From a starter link')
    const original = await ctx.visit(editorPath)
    await original.assertInputValue(original.getByTestId('editor-title-input'), 'Saved draft')
  })

  test('opening a file from a blank cloud fanzine makes Share target a separate copy', async ({
    browserContext,
    visit,
    route,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await saveToCloud(page)
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    await page.getByTestId('fanzine-file-input').setInputFiles({
      name: 'archive.fanzine',
      mimeType: 'application/zip',
      buffer: Buffer.from(
        createMinimalFanzineArchiveBytes({ title: 'For print', coverText: 'Hello' })
      ),
    })
    await page.getByRole('button', { name: 'Open in this tab', exact: true }).click()
    await page.getByTestId('editor-title-input').fill('A new project')
    await page.getByTestId('editor-share-btn').click()
    await page.getByRole('button', { name: 'Save and share', exact: true }).click()
    await page.assertVisible(page.getByRole('button', { name: 'Publish link', exact: true }))
    const library = route('localized.zines.index', { locale: 'en' })
    const opened = await visit(library)
    await opened
      .getByRole('heading', { name: 'A new project', exact: true })
      .getByRole('link')
      .click()
    await opened.assertVisible(opened.getByText('1 of 8 pages', { exact: true }))
    await page.assertUrl(opened.url())
    const original = await visit(library)
    await original
      .getByRole('heading', { name: 'Untitled fanzine', exact: true })
      .getByRole('link')
      .click()
    await original.assertInputValue(original.getByTestId('editor-title-input'), '')
    await original.assertVisible(original.getByText('0 of 8 pages', { exact: true }))
  })

  test('backs up the current cloud edits while an incoming file waits for confirmation', async (ctx) => {
    const { page, title } = await openSavedDraft(ctx)
    await ctx.browserContext.setOffline(true)
    await title.fill('Unsent title')
    await page.getByTestId('page-tile-p1').click()
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    await page.getByLabel('Edit the zine text', { exact: true }).fill('Unsent text')
    await page
      .getByTestId('fanzine-file-input')
      .setInputFiles(createPhotoFanzine(createSolidPngBytes(25, 150, 95)))
    const dialog = page.getByRole('dialog', { name: 'Open Photos in this tab?', exact: true })
    const [backup] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: 'Download .fanzine backup', exact: true }).click(),
    ])
    const archive = inspectFanzineArchive(await backup.path())
    ctx.assert.equal(archive.manifest.title, 'Unsent title')
    ctx.assert.equal(archive.document.pages[1].elements[0].text, 'Unsent text')
  })

  test('keeps unsent edits, history and the cloud destination after {$self}')
    .with(['canceling Open', 'an undecodable embedded image'])
    .run(async (ctx, reason) => {
      const { page, title, editorPath, status } = await openSavedDraft(ctx)
      await ctx.browserContext.setOffline(true)
      await title.fill('Unsent title')
      await page.getByTestId('page-tile-p1').click()
      await page.getByRole('button', { name: 'Text', exact: true }).click()
      const text = page.getByLabel('Edit the zine text', { exact: true })
      await text.fill('Unsent text')
      await text.press('Control+Enter')
      await page.assertVisible(page.getByText('2 of 8 pages', { exact: true }))
      const png = createSolidPngBytes(25, 150, 95)
      const cancel = reason === 'canceling Open'
      await page
        .getByTestId('fanzine-file-input')
        .setInputFiles(createPhotoFanzine(cancel ? png : png.subarray(0, 20)))
      if (cancel) {
        const dialog = page.getByRole('dialog', { name: 'Open Photos in this tab?', exact: true })
        await dialog.getByRole('button', { name: 'Keep my zine', exact: true }).click()
      } else {
        await page.assertVisible(
          page.getByText('One or more embedded images in this file are missing or corrupted.', {
            exact: true,
          })
        )
        await page.assertNotExists(page.getByRole('dialog'))
      }
      await page.assertPath(editorPath)
      await page.assertInputValue(title, 'Unsent title')
      await page.getByRole('button', { name: 'Undo', exact: true }).click()
      await page.assertNotDisabled(page.getByRole('button', { name: 'Redo', exact: true }))
      await ctx.browserContext.setOffline(false)
      await page.assertText(status, 'Saved')
      const original = await ctx.visit(editorPath)
      await original.assertInputValue(original.getByTestId('editor-title-input'), 'Unsent title')
    })

  test('opens a valid archive with an image over the cloud limit in the tab', async (ctx) => {
    const { page } = await openSavedDraft(ctx)
    const photo = Buffer.alloc(15 * 1024 * 1024 + 1)
    createSolidPngBytes(30, 42, 81).copy(photo)
    await page.getByTestId('fanzine-file-input').setInputFiles(createPhotoFanzine(photo))
    await page.getByRole('button', { name: 'Open in this tab', exact: true }).click()
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    const [download] = await Promise.all([page.waitForEvent('download'), downloadByShortcut(page)])
    const archive = inspectFanzineArchive(await download.path())
    ctx.assert.equal(Object.values(archive.document.assets)[0].bytes, photo.length)
    ctx.assert.isTrue(archive.allHashesValid)
  })

  test('a late photo cannot fill the same shape in a reopened file', async ({
    browserContext,
    visit,
    route,
    assert,
    cleanup,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const started = Promise.withResolvers<void>()
    const release = Promise.withResolvers<void>()
    const finished = Promise.withResolvers<void>()
    cleanup(() => release.resolve())
    // Delay only the OS read of the original photo. Let both images decode normally.
    await browserContext.exposeFunction('holdOldPhoto', () => {
      started.resolve()
      return release.promise
    })
    await browserContext.exposeFunction('oldPhotoRead', () => finished.resolve())
    await browserContext.addInitScript(`
      const read = File.prototype.arrayBuffer
      File.prototype.arrayBuffer = async function () {
        if (this.name !== 'old.png') return read.call(this)
        await globalThis.holdOldPhoto()
        const bytes = await read.call(this)
        requestAnimationFrame(() => globalThis.oldPhotoRead())
        return bytes
      }
    `)
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByRole('button', { name: 'Shape', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Rectangle', exact: true }).click()
    const [backup] = await Promise.all([page.waitForEvent('download'), downloadByShortcut(page)])
    await saveToCloud(page)
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    const fill = page.getByRole('button', { name: 'Fill with image', exact: true })
    const [first] = await Promise.all([page.waitForEvent('filechooser'), fill.click()])
    await first.setFiles({
      name: 'old.png',
      mimeType: 'image/png',
      buffer: createSolidPngBytes(255, 0, 0),
    })
    await started.promise
    await page.getByTestId('fanzine-file-input').setInputFiles(await backup.path())
    await page.getByRole('button', { name: 'Discard changes and open', exact: true }).click()
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await page.getByTestId('active-page').drop({
      files: {
        name: 'new.png',
        mimeType: 'image/png',
        buffer: createSolidPngBytes(0, 0, 255),
      },
    })
    await page.assertVisible(page.getByText('new.png', { exact: true }))
    release.resolve()
    await finished.promise
    const [copy] = await Promise.all([page.waitForEvent('download'), downloadByShortcut(page)])
    const opened = inspectFanzineArchive(await copy.path())
    assert.include(opened.document.pages[0].elements[0].fillImage, { fileName: 'new.png' })
  })

  test('saving an opened file through Google keeps the guest browser draft', async ({
    visit,
    route,
  }) => {
    useFakeDisk()
    useFakeGoogleOAuth()
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await seedBrowserDraft(page)
    await openFileOverBrowserDraft(page)
    await saveToCloud(page, 'Sign in to save to cloud')
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    await page.assertInputValue(page.getByTestId('editor-title-input'), 'From file')
    await page.getByRole('link', { name: 'Fanzines home', exact: true }).click()
    await page.getByRole('button', { name: 'Account', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Log out', exact: true }).click()
    await page.assertVisible(page.getByRole('link', { name: 'Log in', exact: true }))
    await page.getByRole('link', { name: 'Make my zine', exact: true }).click()
    await recoverBrowserDraft(page)
  })

  test('protects the last deletion in an untitled file before opening a starter', async ({
    visit,
    route,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.getByTestId('fanzine-file-input').setInputFiles({
      name: 'untitled.fanzine',
      mimeType: 'application/zip',
      buffer: Buffer.from(createMinimalFanzineArchiveBytes({ title: '', coverText: 'Last line' })),
    })
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
    await page.getByTestId('active-page').click({ position: { x: 180, y: 125 } })
    await page.keyboard.press('Delete')
    await page.assertVisible(page.getByText('0 of 8 pages', { exact: true }))
    await page.getByRole('button', { name: 'Templates', exact: true }).click()
    await page.getByRole('button', { name: 'Start with Photo zine', exact: true }).click()
    const dialog = page.getByRole('dialog', {
      name: 'Start a new fanzine with Photo zine?',
      exact: true,
    })
    await page.assertVisible(dialog)
    await dialog.getByRole('button', { name: 'Keep my zine', exact: true }).click()
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
  })

  test('shows a tab-only starter after a failed sign-in save with an existing account draft', async ({
    visit,
    route,
  }) => {
    useFakeGoogleOAuth()
    const editor = route('localized.editor', { locale: 'en' })
    const page = await visit(route('localized.sessions.create', { locale: 'en' }))
    await page.getByRole('button', { name: 'Continue with Google', exact: true }).click()
    const open = page.getByRole('link', { name: 'Make my zine', exact: true })
    await open.click()
    const title = page.getByTestId('editor-title-input')
    await recoverAccountDraft(page)
    await title.fill('Account project')
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await page.getByRole('link', { name: 'Fanzines home', exact: true }).click()
    await page.getByRole('button', { name: 'Discard changes', exact: true }).click()
    await page.getByRole('button', { name: 'Account', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Log out', exact: true }).click()
    await page.assertVisible(page.getByRole('link', { name: 'Log in', exact: true }))
    await open.click()
    await title.fill('Other work')
    await page.route('**/zines', (request) => request.abort('connectionfailed'), { times: 1 })
    await saveToCloud(page, 'Sign in to save to cloud')
    await page.assertText(page.getByTestId('cloud-save-status'), 'Save failed')
    await page.getByRole('button', { name: 'Templates', exact: true }).click()
    await page.getByRole('button', { name: 'Start with Photo zine', exact: true }).click()
    await page.getByRole('button', { name: 'Discard changes and start', exact: true }).click()
    await page.getByRole('button', { name: 'Work in a file only', exact: true }).click()
    await title.fill('A new project')
    await page.assertVisible(page.getByText('Only in this tab', { exact: true }))
    const restored = await visit(editor)
    await recoverBrowserDraft(restored)
  })

  test('a late cloud update cannot attach to an opened file', async (ctx) => {
    const { page, editorPath, title, status } = await openSavedDraft(ctx)
    const release = Promise.withResolvers<void>()
    ctx.cleanup(() => release.resolve())
    await page.route(
      '**/zines/*',
      async (request) => {
        const response = await request.fetch()
        await release.promise
        await request.fulfill({ response })
      },
      { times: 1 }
    )
    await title.fill('Last saved title')
    await title.press('Control+s')
    await page.assertText(status, 'Saving…')
    await page.getByTestId('fanzine-file-input').setInputFiles({
      name: 'separate.fanzine',
      mimeType: 'application/zip',
      buffer: Buffer.from(
        createMinimalFanzineArchiveBytes({ title: 'Separate', coverText: 'New pages' })
      ),
    })
    await page.getByRole('button', { name: 'Discard changes and open', exact: true }).click()
    await title.fill('Only on this device')
    const delayed = page.waitForResponse('**/zines/*')
    release.resolve()
    const response = await delayed
    await response.finished()
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await page.assertNotExists(status)
    await page.assertInputValue(title, 'Only on this device')
    const original = await ctx.visit(editorPath)
    await original.assertInputValue(original.getByTestId('editor-title-input'), 'Last saved title')
  })
})
