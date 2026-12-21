import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { urlFor } from '@adonisjs/core/services/url_builder'
import limiter from '@adonisjs/limiter/services/main'
import {
  chooseReplacement,
  dropCommittedUpdateResponse,
  importToMyFanzines,
  openSavedDraft,
} from '#tests/helpers/cloud_editor'
import {
  createMinimalFanzineArchiveBytes,
  inspectFanzineArchive,
} from '#tests/helpers/fanzine_inspect'
import { recordProjectWrites, saveFile } from '#tests/helpers/save_menu'
import { useFakeDisk } from '#tests/helpers/drive'
import {
  createPhotoFanzine,
  getXsrfHeader,
  createSolidPngBytes,
  setupPublishedZine,
  sizedPng,
} from '#tests/helpers/zine_fixtures'
import { library, status as responseStatus } from '#tests/helpers/image_quota'
import { seedAssetsSummingToBytes } from '#tests/helpers/entitlement_fixtures'
import { FREE_MAX_ASSET_BYTES_PER_USER } from '#values/zine_limits'
import { UserFactory } from '#database/factories/user_factory'

test.group('Replace from file', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(async ({ context }) => {
    // Routing even sw.js can strip multipart cover bytes in WebKit.
    await context.browserContext.addInitScript('delete Navigator.prototype.serviceWorker')
    await context.browserContext.initiateSession({ domain: process.env.HOST })
  })
  group.each.teardown(() => limiter.clear(['memory']))

  test('backs up pending edits and keeps the original when replacement is canceled', async (ctx) => {
    useFakeDisk()
    const { page, title, editorPath } = await openSavedDraft(ctx)
    await title.fill('Library edition')
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    await page.getByLabel('Edit the zine text', { exact: true }).fill('Last change')
    await chooseReplacement(page)
    const dialog = page.getByRole('dialog', { name: 'Replace “Library edition”?', exact: true })
    await page.assertTextContains(dialog, 'weekend.fanzine')
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: 'Download .fanzine backup', exact: true }).click(),
    ])
    const backup = inspectFanzineArchive(await download.path())
    ctx.assert.equal(backup.manifest.title, 'Library edition')
    ctx.assert.include(JSON.stringify(backup.document.pages), 'Last change')
    await dialog.getByRole('button', { name: 'Keep my zine', exact: true }).click()
    await page.assertPath(editorPath)
    await page.reload()
    await page.assertInputValue(title, 'Library edition')
    const editable = await saveFile(page)
    const reopened = inspectFanzineArchive(await editable.path())
    ctx.assert.deepEqual(reopened.document.pages, backup.document.pages)
  })

  test('even empty pages require confirmation after a backup and adopt the file styles and print settings', async ({
    browserContext,
    visit,
    route,
    assert,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const title = page.getByTestId('editor-title-input')
    await title.fill('Empty edition')
    await title.press('Control+s')
    await page.assertPathMatches(/^\/en\/zines\/\d+\/edit$/)
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    const writes = recordProjectWrites(page)
    await chooseReplacement(page, {
      name: 'green.fanzine',
      mimeType: 'application/zip',
      buffer: Buffer.from(
        createMinimalFanzineArchiveBytes({
          title: 'Green edition',
          coverText: 'Green',
          guides: false,
          backgroundColor: '#edffbd',
        })
      ),
    })
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download .fanzine backup', exact: true }).click(),
    ])
    assert.equal(inspectFanzineArchive(await download.path()).manifest.elementCount, 0)
    assert.isEmpty(writes)
    await page.getByRole('button', { name: 'Replace contents', exact: true }).click()
    await page.assertVisible(page.getByText('Fanzine replaced', { exact: true }))
    await page.reload()
    await page.assertInputValue(title, 'Empty edition')
    const editable = await saveFile(page)
    const saved = inspectFanzineArchive(await editable.path())
    assert.equal(saved.document.pages[0].style.backgroundColor, '#edffbd')
    assert.isFalse(saved.document.print.guides)
  })

  test('discloses a fallback font before the creator confirms replacement', async (ctx) => {
    const { page } = await openSavedDraft(ctx)
    const writes = recordProjectWrites(page)
    await chooseReplacement(page, {
      name: 'future.fanzine',
      mimeType: 'application/zip',
      buffer: Buffer.from(
        createMinimalFanzineArchiveBytes({
          title: 'From tomorrow',
          coverText: 'Green',
          fontFamily: 'FutureDisplay',
        })
      ),
    })
    await page.assertTextContains(page.getByRole('dialog'), 'replaced with the default font')
    ctx.assert.isEmpty(writes)
  })

  test('stops before uploading an image when the signed-in account has changed', async (ctx) => {
    const { page, title } = await openSavedDraft(ctx)
    const writes = recordProjectWrites(page)
    await chooseReplacement(page, createPhotoFanzine(createSolidPngBytes(25, 50, 75)))
    const confirm = page.getByRole('button', { name: 'Replace contents', exact: true })
    await page.assertVisible(confirm)
    await ctx.browserContext.loginAs(await UserFactory.create())
    await confirm.click()
    await page.assertVisible(page.getByText('Private tab locked', { exact: true }))
    await page.assertNotVisible(title)
    ctx.assert.isEmpty(writes)
  })

  test('rejects an undecodable image before confirmation and keeps the original canvas', async (ctx) => {
    const { page, title, editorPath } = await openSavedDraft(ctx)
    const writes = recordProjectWrites(page)
    await chooseReplacement(
      page,
      createPhotoFanzine(createSolidPngBytes(21, 22, 23).subarray(0, 20))
    )
    await page.assertVisible(
      page.getByText('One or more embedded images in this file are missing or corrupted.', {
        exact: true,
      })
    )
    await page.assertNotExists(page.getByRole('dialog'))
    await page.assertPath(editorPath)
    await page.assertInputValue(title, 'Saved draft')
    ctx.assert.isEmpty(writes)
  })

  test('checks the decoded image dimensions before uploading a replacement', async (ctx) => {
    const { page } = await openSavedDraft(ctx)
    const writes = recordProjectWrites(page)
    await chooseReplacement(page, createPhotoFanzine(createSolidPngBytes(25, 50, 75, 9000)))
    const dialog = page.getByRole('dialog')
    await page.assertTextContains(dialog, '8192 pixels')
    await page.assertVisible(dialog.getByRole('button', { name: 'Open in this tab', exact: true }))
    ctx.assert.isEmpty(writes)
  })

  test('offers the complete file separately when the cloud rejects an image over 15 MiB', async (ctx) => {
    const { page, editorPath, title } = await openSavedDraft(ctx)
    const writes = recordProjectWrites(page)
    await chooseReplacement(page, createPhotoFanzine(sizedPng(16)))
    await page.getByRole('dialog').waitFor()
    await page.assertTextContains(page.getByRole('dialog'), '15 MiB')
    ctx.assert.isEmpty(writes)
    await page.assertInputValue(title, 'Saved draft')
    await page.getByRole('button', { name: 'Open in this tab', exact: true }).click()
    await page.assertInputValue(title, 'Photos')
    const editable = await saveFile(page)
    const archive = inspectFanzineArchive(await editable.path())
    ctx.assert.equal(Object.values(archive.document.assets)[0].bytes, 16 * 1024 * 1024)
    const original = await ctx.visit(editorPath)
    await original.assertInputValue(original.getByTestId('editor-title-input'), 'Saved draft')
  })

  test('replaces the newly imported copy in place at capacity', async (ctx) => {
    useFakeDisk()
    const owner = await UserFactory.create()
    const original = sizedPng(1)
    await seedAssetsSummingToBytes(owner, FREE_MAX_ASSET_BYTES_PER_USER - original.length)
    await ctx.browserContext.loginAs(owner)
    const page = await ctx.visit(ctx.route('localized.editor', { locale: 'en' }))
    await importToMyFanzines(page, createPhotoFanzine(original).buffer)
    await page.assertPathMatches(/^\/en\/zines\/\d+\/edit$/)
    const imported = new URL(page.url()).pathname
    const photo = createSolidPngBytes(25, 50, 75)
    await chooseReplacement(page, createPhotoFanzine(photo))
    await page.getByRole('button', { name: 'Replace contents', exact: true }).click()
    await page.assertVisible(page.getByText('Fanzine replaced', { exact: true }))
    await page.assertPath(imported)
    await page.reload()
    const download = await saveFile(page)
    const archive = inspectFanzineArchive(await download.path())
    ctx.assert.deepEqual(
      Object.values(archive.document.assets).map((asset) => asset.bytes),
      [photo.length]
    )
  })

  test('replaces a private photo at capacity but keeps space for a published photo ({published})')
    .with([{ published: false }, { published: true }])
    .run(async ({ assert, browserContext, visit, route }, { published }) => {
      useFakeDisk()
      const owner = await library()
      const { id, bytes } = await owner.createImageDraft()
      if (published) assert.equal(await responseStatus(owner.publish(id)), 200)
      await seedAssetsSummingToBytes(owner.user, FREE_MAX_ASSET_BYTES_PER_USER - bytes)
      await browserContext.loginAs(owner.user)
      const path = route('localized.zines.edit', { locale: 'en', id })
      const page = await visit(path)
      const photo = createSolidPngBytes(25, 50, 75)
      await chooseReplacement(page, createPhotoFanzine(photo))
      await page.getByRole('button', { name: 'Replace contents', exact: true }).click()
      if (published) {
        await page.assertTextContains(page.getByRole('dialog'), 'Image storage full')
        await page.getByRole('button', { name: 'Open in this tab', exact: true }).click()
        await page.assertInputValue(page.getByTestId('editor-title-input'), 'Photos')
      } else {
        await page.assertVisible(page.getByText('Fanzine replaced', { exact: true }))
      }
      const reopened = await visit(path)
      await reopened.assertInputValue(reopened.getByTestId('editor-title-input'), 'Test Zine')
      const editable = await saveFile(reopened)
      const archive = inspectFanzineArchive(await editable.path())
      assert.equal(
        Object.values(archive.document.assets)[0].bytes,
        published ? bytes : photo.length
      )
    })

  test('a rejected multi-photo replacement leaves room for a smaller replacement', async (ctx) => {
    useFakeDisk()
    const owner = await library()
    const { id, bytes } = await owner.createImageDraft()
    await seedAssetsSummingToBytes(owner.user, FREE_MAX_ASSET_BYTES_PER_USER - bytes)
    await ctx.browserContext.loginAs(owner.user)
    const page = await ctx.visit(ctx.route('localized.zines.edit', { locale: 'en', id }))
    const replace = page.getByRole('button', { name: 'Replace contents', exact: true })
    await chooseReplacement(
      page,
      createPhotoFanzine(createSolidPngBytes(1, 2, 3), createSolidPngBytes(3, 2, 1))
    )
    await replace.click()
    await page.assertTextContains(page.getByRole('dialog'), 'Image storage full')
    await page.getByRole('button', { name: 'Keep my zine', exact: true }).click()
    await chooseReplacement(page, createPhotoFanzine(createSolidPngBytes(6, 7, 8)))
    await replace.click()
    await page.assertVisible(page.getByText('Fanzine replaced', { exact: true }))
  })

  test('offers the valid file as an independent project after a concurrent edit', async (ctx) => {
    const { page, editorPath, title } = await openSavedDraft(ctx)
    await chooseReplacement(page)
    const other = await ctx.visit(editorPath)
    const rename = other.getByTestId('editor-title-input')
    await rename.fill('Newer version')
    await rename.press('Control+s')
    await other.assertText(other.getByTestId('cloud-save-status'), 'Saved')
    await page.getByRole('button', { name: 'Replace contents', exact: true }).click()
    await page.assertTextContains(page.getByRole('dialog'), 'Review the newer cloud version')
    await page.assertInputValue(title, 'Saved draft')
    await page.getByRole('button', { name: 'Open in this tab', exact: true }).click()
    await page.assertInputValue(title, 'From file')
    await page.assertPath(ctx.route('localized.editor', { locale: 'en' }))
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await other.reload()
    await other.assertInputValue(rename, 'Newer version')
  })

  test('settles a delayed replacement against the unchanged version before reporting success', async (ctx) => {
    useFakeDisk()
    const { page, id } = await openSavedDraft(ctx)
    await chooseReplacement(page)
    await page.route('**/zines/*', async (request) => {
      if (request.request().method() !== 'PATCH') return request.fallback()
      await request.abort('connectionclosed')
      await page.unroute('**/zines/*')
    })
    await page.getByRole('button', { name: 'Replace contents', exact: true }).click()
    await page.assertVisible(page.getByText('Fanzine replaced', { exact: true }))
    const late = await ctx.browserContext.request.patch(urlFor.patch('zines.update', { id }).url, {
      headers: await getXsrfHeader(ctx.browserContext),
      data: { expectedVersion: 1, title: 'Delayed edit' },
    })
    ctx.assert.equal(late.status(), 409)
    const editable = await saveFile(page)
    ctx.assert.equal(
      inspectFanzineArchive(await editable.path()).document.pages[0].elements[0].text,
      'Weekend pages'
    )
  })

  test('a lost response cannot mistake a different edit at the next version for a replacement', async (ctx) => {
    useFakeDisk()
    const { page, id, editorPath, title } = await openSavedDraft(ctx)
    const writes = recordProjectWrites(page)
    await chooseReplacement(page)
    await page.route('**/zines/*', async (request) => {
      if (request.request().method() !== 'PATCH') return request.fallback()
      const competing = await ctx.browserContext.request.patch(
        urlFor.patch('zines.update', { id }).url,
        {
          headers: await getXsrfHeader(ctx.browserContext),
          data: { expectedVersion: 1, title: 'Other tab' },
        }
      )
      ctx.assert.equal(competing.status(), 200)
      await request.abort('connectionclosed')
    })
    await page.getByRole('button', { name: 'Replace contents', exact: true }).click()
    await page.assertTextContains(page.getByRole('dialog'), 'Review the newer cloud version')
    await page.assertInputValue(title, 'Saved draft')
    ctx.assert.deepEqual(writes, [`/zines/${id}`])
    const reopened = await ctx.visit(editorPath)
    await reopened.assertInputValue(reopened.getByTestId('editor-title-input'), 'Other tab')
  })

  test('a disconnect after the write only permits checking the uncertain result on reconnect', async (ctx) => {
    useFakeDisk()
    const { page, id } = await openSavedDraft(ctx)
    const writes = recordProjectWrites(page)
    await chooseReplacement(page)
    await dropCommittedUpdateResponse(page, () => ctx.browserContext.setOffline(true))
    await page.getByRole('button', { name: 'Replace contents', exact: true }).click()
    await page.assertTextContains(page.getByRole('dialog'), 'We couldn’t confirm the replacement')
    await ctx.browserContext.setOffline(false)
    await page.getByRole('button', { name: 'Check again', exact: true }).click()
    await page.assertVisible(page.getByText('Fanzine replaced', { exact: true }))
    ctx.assert.deepEqual(writes, [`/zines/${id}`])
    const editable = await saveFile(page)
    const saved = inspectFanzineArchive(await editable.path())
    ctx.assert.equal(saved.document.pages[0].elements[0].text, 'Weekend pages')
  })

  test('recovers the committed replacement after losing the response without replaying it', async (ctx) => {
    useFakeDisk()
    const { page, id, editorPath, status, title } = await openSavedDraft(ctx)
    const writes = recordProjectWrites(page)
    await chooseReplacement(page, createPhotoFanzine(createSolidPngBytes(25, 50, 75)))
    let dropped = false
    await dropCommittedUpdateResponse(page, async () => {
      dropped = true
    })
    await page.getByRole('button', { name: 'Replace contents', exact: true }).click()
    await page.assertVisible(page.getByText('Fanzine replaced', { exact: true }))
    await page.assertText(status, 'Saved')
    ctx.assert.isTrue(dropped)
    ctx.assert.deepEqual(writes, ['/zine-assets', `/zines/${id}`])
    await title.fill('Still connected')
    await title.press('Control+s')
    await page.assertText(status, 'Saved')
    const reopened = await ctx.visit(editorPath)
    await reopened.assertInputValue(reopened.getByTestId('editor-title-input'), 'Still connected')
    const editable = await saveFile(reopened)
    const saved = inspectFanzineArchive(await editable.path())
    ctx.assert.lengthOf(saved.assetPaths, 1)
    ctx.assert.isTrue(saved.allHashesValid)
  })

  test('requires an online confirmation after reconnecting in {locale}')
    .with([
      {
        locale: 'es',
        width: 320,
        height: 640,
        action: 'Reemplazar desde un archivo',
        offline: 'Sin conexión',
        confirm: 'Reemplazar contenido',
        success: 'Fanzine reemplazado',
      },
      {
        locale: 'fr',
        width: 844,
        height: 390,
        action: 'Remplacer à partir d’un fichier',
        offline: 'Hors ligne',
        confirm: 'Remplacer le contenu',
        success: 'Fanzine remplacé',
      },
      {
        locale: 'pt-br',
        width: 390,
        height: 844,
        action: 'Substituir a partir de um arquivo',
        offline: 'Sem conexão',
        confirm: 'Substituir conteúdo',
        success: 'Fanzine substituído',
      },
    ])
    .run(
      async (
        { browserContext, visit, route, assert },
        { locale, width, height, action, offline, confirm, success }
      ) => {
        useFakeDisk()
        const { author, zine } = await setupPublishedZine()
        await browserContext.loginAs(author)
        const id = zine.id
        const page = await visit(
          locale === 'es'
            ? route('zines.edit', { id })
            : route('localized.zines.edit', { locale, id })
        )
        await page.setViewportSize({ width, height })
        const writes = recordProjectWrites(page)
        await chooseReplacement(page, undefined, action)
        const dialog = page.getByRole('dialog')
        await page.assertTextContains(dialog, 'weekend.fanzine')
        await browserContext.setOffline(true)
        await page.assertDisabled(dialog.getByRole('button', { name: offline, exact: true }))
        await browserContext.setOffline(false)
        const replace = dialog.getByRole('button', { name: confirm, exact: true })
        await page.assertVisible(replace)
        assert.isEmpty(writes)
        await replace.click()
        await page.assertVisible(page.getByText(success, { exact: true }))
      }
    )

  test('a different tab must review the replacement before it can update a publication', async ({
    visit,
    route,
    browserContext,
  }) => {
    useFakeDisk()
    const { author, zine } = await setupPublishedZine()
    await browserContext.loginAs(author)
    const editor = route('localized.zines.edit', { locale: 'en', id: zine.id })
    const old = await visit(editor)
    await old.getByTestId('editor-share-btn').click()
    await old.getByTestId('publish-zine-btn').click()
    const confirm = old.getByRole('button', { name: 'Confirm update', exact: true })
    await old.assertVisible(confirm)
    const page = await visit(editor)
    await chooseReplacement(page)
    await page.getByRole('button', { name: 'Replace contents', exact: true }).click()
    await page.assertVisible(page.getByText('Fanzine replaced', { exact: true }))
    await confirm.click()
    await old.assertVisible(
      old.getByRole('button', { name: 'Review current version', exact: true })
    )
  })

  test('a phone replacement reopens from the same library entry with the original title', async (ctx) => {
    useFakeDisk()
    const { page, editorPath } = await openSavedDraft(ctx)
    await page.setViewportSize({ width: 390, height: 844 })
    await chooseReplacement(page)
    await page.getByRole('button', { name: 'Replace contents', exact: true }).click()
    await page.assertVisible(page.getByText('Fanzine replaced', { exact: true }))
    await page.assertPath(editorPath)
    const list = await ctx.visit(ctx.route('localized.zines.index', { locale: 'en' }))
    await list.getByRole('heading', { name: 'Saved draft', exact: true }).getByRole('link').click()
    await list.assertPath(editorPath)
    await list.assertInputValue(list.getByTestId('editor-title-input'), 'Saved draft')
    const editable = await saveFile(list)
    ctx.assert.equal(
      inspectFanzineArchive(await editable.path()).document.pages[0].elements[0].text,
      'Weekend pages'
    )
  })

  test('the same reader link serves the original download until a deliberate update', async ({
    visit,
    route,
    assert,
    browserContext,
    browser,
    cleanup,
  }) => {
    useFakeDisk()
    const { author, zine, publication } = await setupPublishedZine({ allowDownloadFanzine: true })
    await browserContext.loginAs(author)
    const page = await visit(route('localized.zines.edit', { locale: 'en', id: zine.id }))
    await chooseReplacement(page)
    await page.getByRole('button', { name: 'Replace contents', exact: true }).click()
    await page.assertVisible(page.getByText('Fanzine replaced', { exact: true }))

    const guest = await browser.newContext({ baseURL: new URL(page.url()).origin })
    cleanup(() => guest.close())
    const reader = await guest.visit(
      route('published_zines.show', { publicId: publication.publicId })
    )
    const download = reader.getByTestId('reader-download-fanzine-btn')
    const [before] = await Promise.all([reader.waitForEvent('download'), download.click()])
    assert.equal(
      inspectFanzineArchive(await before.path()).document.pages[0].elements[0].text,
      'Print Me'
    )

    await page.getByTestId('editor-share-btn').click()
    await page.getByTestId('publish-zine-btn').click()
    await page.getByRole('button', { name: 'Confirm update', exact: true }).click()
    await page.assertVisible(page.getByText('Published version updated', { exact: true }))
    await reader.reload()
    await reader.assertVisible(reader.getByText('by Ada Ink', { exact: true }))
    const [after] = await Promise.all([reader.waitForEvent('download'), download.click()])
    assert.equal(
      inspectFanzineArchive(await after.path()).document.pages[0].elements[0].text,
      'Weekend pages'
    )
  })
})
