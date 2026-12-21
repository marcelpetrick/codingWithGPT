import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import limiter from '@adonisjs/limiter/services/main'
import { UserFactory } from '#database/factories/user_factory'
import {
  createPhotoFanzine,
  sizedPng,
  createSolidPngBytes,
  createDraftZineForUser,
  setupPublishedZine,
} from '#tests/helpers/zine_fixtures'
import { readAsGuest } from '#tests/helpers/publication'
import { saveFile, downloadByShortcut } from '#tests/helpers/save_menu'
import { seedAssetsSummingToBytes } from '#tests/helpers/entitlement_fixtures'
import { FREE_MAX_ASSET_BYTES_PER_USER } from '#values/zine_limits'
import { useFakeDisk } from '#tests/helpers/drive'
import {
  delayCreationResponse,
  importToMyFanzines,
  loseNextCreationResponse,
} from '#tests/helpers/cloud_editor'
import { inspectFanzineArchive } from '#tests/helpers/fanzine_inspect'

test.group('Import to My fanzines', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(async ({ context }) => {
    await context.browserContext.initiateSession({ domain: process.env.HOST })
    // Routing even sw.js can strip multipart cover bytes in WebKit.
    await context.browserContext.addInitScript('delete Navigator.prototype.serviceWorker')
    return () => limiter.clear(['memory'])
  })

  test('names the cloud destination before choosing a file in {locale} only while online')
    .with([
      { locale: 'es', label: 'Importar a Mis fanzines', open: 'Abrir .fanzine…' },
      { locale: 'fr', label: 'Importer dans Mes fanzines', open: 'Ouvrir .fanzine…' },
      { locale: 'pt-br', label: 'Importar para Meus fanzines', open: 'Abrir .fanzine…' },
    ] as const)
    .run(async ({ browserContext, visit, route }, { locale, label, open }) => {
      await browserContext.loginAs(await UserFactory.create())
      const page = await visit(
        locale === 'es' ? route('editor') : route('localized.editor', { locale })
      )
      await page.setViewportSize({ width: 844, height: 390 })
      await page.getByTestId('editor-file-menu').click()
      const item = page.getByRole('menuitem', { name: label, exact: true })
      await page.assertVisible(item)
      await browserContext.setOffline(true)
      await page.assertVisible(page.getByRole('menuitem', { name: open, exact: true }))
      await page.assertNotExists(item)
    })

  test('offers guests direct Open only', async ({ visit, route }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByTestId('editor-file-menu').click()
    await page.assertVisible(page.getByRole('menuitem', { name: 'Open .fanzine…', exact: true }))
    await page.assertNotExists(
      page.getByRole('menuitem', { name: 'Import to My fanzines', exact: true })
    )
  })

  test('backs up the current tab before importing a different file', async ({
    browserContext,
    visit,
    route,
    assert,
  }) => {
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByRole('button', { name: 'Work in a file only', exact: true }).click()
    await page.getByLabel('Fanzine title', { exact: true }).fill('Unsent title')
    await importToMyFanzines(page)
    const dialog = page.getByRole('dialog', { name: 'Import Sunday to My fanzines?', exact: true })
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: 'Download .fanzine backup', exact: true }).click(),
    ])
    assert.equal(inspectFanzineArchive(await download.path()).manifest.title, 'Unsent title')
  })

  test('preserves tab-only edits without creating a copy after {$self}')
    .with(['cancellation', 'an invalid archive', 'an undecodable image'])
    .run(async ({ browserContext, visit, route }, reason) => {
      useFakeDisk()
      await browserContext.loginAs(await UserFactory.create())
      const page = await visit(route('localized.editor', { locale: 'en' }))
      await page.getByRole('button', { name: 'Work in a file only', exact: true }).click()
      const title = page.getByLabel('Fanzine title', { exact: true })
      await title.fill('Unsent title')
      if (reason === 'cancellation') {
        await importToMyFanzines(page)
        const dialog = page.getByRole('dialog', {
          name: 'Import Sunday to My fanzines?',
          exact: true,
        })
        await dialog.getByRole('button', { name: 'Keep my zine', exact: true }).click()
      } else {
        const corrupt = reason === 'an invalid archive'
        const png = createSolidPngBytes(22, 38, 89)
        await importToMyFanzines(
          page,
          corrupt ? Buffer.from('not a zip') : createPhotoFanzine(png.subarray(0, 20)).buffer
        )
        await page.assertVisible(
          page.getByText(
            corrupt
              ? 'This file is not a valid or intact .fanzine archive.'
              : 'One or more embedded images in this file are missing or corrupted.',
            { exact: true }
          )
        )
        await page.assertNotExists(page.getByRole('dialog'))
      }
      await page.assertInputValue(title, 'Unsent title')
      const library = await visit(route('localized.zines.index', { locale: 'en' }))
      await library.assertVisible(library.getByTestId('zines-empty'))
    })

  test('leaves the {$self} version of a same-title fanzine untouched')
    .with(['editable', 'published'])
    .run(async ({ browserContext, visit, route, assert }, version) => {
      useFakeDisk()
      const { author, zine, publication } = await setupPublishedZine({
        title: 'Sunday',
        coverText: 'Original',
      })
      await browserContext.loginAs(author)
      const editor = route('localized.zines.edit', { locale: 'en', id: zine.id })
      const page = await visit(editor)
      await importToMyFanzines(page)
      await page.getByRole('button', { name: 'Import to My fanzines', exact: true }).click()
      await page.assertNotVisible(page.getByRole('dialog'))
      await page.assertVisible(page.getByText('Cloud version created', { exact: true }))
      if (version === 'published') {
        const reader = await readAsGuest(
          route('published_zines.show', { publicId: publication.publicId })
        )
        assert.include(reader.document.pages[0].elements[0], { text: 'Original' })
        return
      }
      const original = await visit(editor)
      const originalFile = await saveFile(original)
      const saved = inspectFanzineArchive(await originalFile.path())
      assert.equal(saved.document.pages[0].elements[0].text, 'Original')
    })

  test('keeps a pending Share request with the previous project', async ({
    browserContext,
    visit,
    route,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByRole('button', { name: 'Work in a file only', exact: true }).click()
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    await page.getByLabel('Edit the zine text', { exact: true }).fill('Ready to share')
    await page.getByTestId('editor-share-btn').click()
    const release = Promise.withResolvers<void>()
    await delayCreationResponse(page, () => release.promise)
    const dialog = page.getByRole('dialog', { name: 'Import Sunday to My fanzines?', exact: true })
    try {
      await Promise.all([
        page.waitForRequest('**/zines'),
        page.getByRole('button', { name: 'Save and share', exact: true }).click(),
      ])
      await importToMyFanzines(page)
      await page.assertVisible(dialog)
    } finally {
      release.resolve()
    }
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    const share = page.getByRole('dialog', { name: 'Share digital fanzine', exact: true })
    await page.assertNotExists(share)
    await dialog.getByRole('button', { name: 'Import to My fanzines', exact: true }).click()
    await page.assertInputValue(page.getByTestId('editor-title-input'), 'Sunday')
    await page.assertNotExists(share)
  })

  test('stops waiting for an import and recovers the committed copy on retry', async ({
    browserContext,
    visit,
    route,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const release = Promise.withResolvers<void>()
    const committed = Promise.withResolvers<void>()
    await delayCreationResponse(page, () => {
      committed.resolve()
      return release.promise
    })
    try {
      await importToMyFanzines(page)
      await committed.promise
      const stop = page.getByRole('button', { name: 'Stop waiting', exact: true })
      await page.assertVisible(stop)
      await stop.click()
      await page.getByRole('button', { name: 'Retry', exact: true }).click()
      await page.assertPathMatches(/^\/en\/zines\/\d+\/edit$/)
    } finally {
      release.resolve()
    }
    const library = await visit(route('localized.zines.index', { locale: 'en' }))
    await library.assertElementsCount(library.getByRole('article'), 1)
  })

  test('recovers one private copy with its image after a lost response', async ({
    browserContext,
    visit,
    route,
    assert,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const photos = createPhotoFanzine(sizedPng(2))
    await loseNextCreationResponse(page)
    await importToMyFanzines(page, photos.buffer)
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Retry', exact: true }).click()
    await page.assertPathMatches(/^\/en\/zines\/\d+\/edit$/)
    await page.reload()
    const download = await saveFile(page)
    const archive = inspectFanzineArchive(await download.path())
    assert.equal(archive.document.pages[0].elements[1].type, 'image')
    assert.equal(Object.values(archive.document.assets)[0].bytes, 2 * 1024 * 1024)
    assert.isTrue(archive.allHashesValid)
    const shelf = await visit(route('localized.zines.index', { locale: 'en' }))
    await shelf.assertElementsCount(shelf.getByRole('article'), 1)
    await shelf.assertTextContains(
      shelf.getByRole('meter', { name: 'Image storage', exact: true }),
      '2MB / 50MB'
    )
    await shelf.assertVisible(shelf.getByText('Private draft', { exact: true }))
  })

  test('keeps edits made in another tab after the import response was lost', async ({
    browserContext,
    visit,
    route,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const editor = route('localized.editor', { locale: 'en' })
    const page = await visit(editor)
    await loseNextCreationResponse(page)
    await importToMyFanzines(page)
    const retry = page.getByRole('button', { name: 'Retry', exact: true })
    await page.assertVisible(retry)
    const other = await visit(route('localized.zines.index', { locale: 'en' }))
    await other.getByRole('heading', { name: 'Sunday', exact: true }).getByRole('link').click()
    const title = other.getByTestId('editor-title-input')
    await title.fill('Newer edition')
    await title.press('Control+s')
    await other.assertText(other.getByTestId('cloud-save-status'), 'Saved')
    await retry.click()
    await page.assertTextContains(page.getByRole('dialog'), 'This copy has changed since import.')
    await page.assertNotExists(retry)
    await page.assertPath(editor)
    await other.reload()
    await other.assertInputValue(title, 'Newer edition')
  })

  test('charges twice for two deliberate imports of the same photo', async ({
    browserContext,
    visit,
    route,
    assert,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const photos = createPhotoFanzine(sizedPng(2))
    await importToMyFanzines(page, photos.buffer)
    await page.assertPathMatches(/^\/en\/zines\/\d+\/edit$/)
    const first = page.url()
    await importToMyFanzines(page, photos.buffer)
    await page.getByRole('button', { name: 'Import to My fanzines', exact: true }).click()
    await page.assertNotVisible(page.getByRole('dialog'))
    assert.notEqual(page.url(), first)
    const shelf = await visit(route('localized.zines.index', { locale: 'en' }))
    await shelf.assertTextContains(
      shelf.getByRole('meter', { name: 'Image storage', exact: true }),
      '4MB / 50MB'
    )
    await shelf.assertElementsCount(shelf.getByRole('heading', { name: 'Photos', exact: true }), 2)
    await shelf.assertElementsCount(shelf.getByText('Private draft', { exact: true }), 2)
  })

  test('leaves the cloud original open when image storage is full', async ({
    browserContext,
    visit,
    route,
  }) => {
    useFakeDisk()
    const user = await UserFactory.create()
    await seedAssetsSummingToBytes(user, FREE_MAX_ASSET_BYTES_PER_USER)
    const original = await createDraftZineForUser(user, 'Original')
    await browserContext.loginAs(user)
    const editor = route('localized.zines.edit', { id: original.id, locale: 'en' })
    const page = await visit(editor)
    await importToMyFanzines(page, createPhotoFanzine(createSolidPngBytes(80, 90, 100)).buffer)
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Import to My fanzines', exact: true }).click()
    await page.assertTextContains(dialog, 'Image storage full')
    await page.assertVisible(dialog.getByRole('button', { name: 'Open in this tab', exact: true }))
    await dialog.getByRole('button', { name: 'Keep my zine', exact: true }).click()
    await page.assertPath(editor)
    await page.assertInputValue(page.getByTestId('editor-title-input'), 'Original')
    const library = await visit(route('localized.zines.index', { locale: 'en' }))
    await library.assertNotExists(library.getByRole('heading', { name: 'Photos', exact: true }))
  })

  test('explains the cloud pixel limit before opening a wide image over unsaved work', async ({
    browserContext,
    visit,
    route,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByRole('button', { name: 'Work in a file only', exact: true }).click()
    const title = page.getByLabel('Fanzine title', { exact: true })
    await title.fill('Still here')
    await importToMyFanzines(page, createPhotoFanzine(createSolidPngBytes(25, 50, 75, 9000)).buffer)
    const dialog = page.getByRole('dialog')
    await page.assertTextContains(dialog, '8192 pixels')
    await dialog.getByRole('button', { name: 'Open in this tab', exact: true }).click()
    await page.assertVisible(
      dialog.getByRole('button', { name: 'Discard changes and open', exact: true })
    )
    await dialog.getByRole('button', { name: 'Keep my zine', exact: true }).click()
    await page.assertInputValue(title, 'Still here')
  })

  test('opens a 16 MiB photo intact in this tab on a phone', async ({
    assert,
    browserContext,
    visit,
    route,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 390, height: 844 })
    await importToMyFanzines(page, createPhotoFanzine(sizedPng(16)).buffer)
    const dialog = page.getByRole('dialog')
    await page.assertTextContains(dialog, 'Cloud images can be up to 15 MiB each.')
    await dialog.getByRole('button', { name: 'Open in this tab', exact: true }).click()
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    const [download] = await Promise.all([page.waitForEvent('download'), downloadByShortcut(page)])
    const archive = inspectFanzineArchive(await download.path())
    assert.equal(archive.document.pages[0].elements[1].type, 'image')
    assert.equal(Object.values(archive.document.assets)[0].bytes, 16 * 1024 * 1024)
    assert.isTrue(archive.allHashesValid)
    const library = await visit(route('localized.zines.index', { locale: 'en' }))
    await library.assertVisible(library.getByTestId('zines-empty'))
  })

  test('persists the imported title and pages before the first edit', async ({
    browserContext,
    visit,
    route,
    assert,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await importToMyFanzines(page)
    await page.assertPathMatches(/^\/en\/zines\/\d+\/edit$/)
    await page.reload()
    await page.assertInputValue(page.getByTestId('editor-title-input'), 'Sunday')
    const download = await saveFile(page)
    const archive = inspectFanzineArchive(await download.path())
    assert.equal(archive.document.pages[0].elements[0].text, 'A new edition')
  })

  test('autosaves subsequent edits to the confirmed import', async ({
    browserContext,
    visit,
    route,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await importToMyFanzines(page)
    await page.assertPathMatches(/^\/en\/zines\/\d+\/edit$/)
    const status = page.getByTestId('cloud-save-status')
    await page.assertText(status, 'Saved')
    const title = page.getByLabel('Fanzine title', { exact: true })
    await page.assertInputValue(title, 'Sunday')
    await title.fill('Monday')
    await page.assertText(status, 'Only in this tab')
    await page.assertText(status, 'Saved')
    await page.reload()
    await page.assertInputValue(title, 'Monday')
  })
})
