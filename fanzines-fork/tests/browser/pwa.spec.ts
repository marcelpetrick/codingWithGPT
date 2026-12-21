import { saveToCloud, downloadByShortcut } from '#tests/helpers/save_menu'
import { readFileSync } from 'node:fs'
import app from '@adonisjs/core/services/app'
import { inspectPdf } from '#tests/helpers/pdf_inspect'
import { inspectZipPngArchive } from '#tests/helpers/zip_inspect'
import drive from '@adonisjs/drive/services/main'
import { useFakeDisk } from '#tests/helpers/drive'
import { setupImageDraft } from '#tests/helpers/r2_images'
import { test, timeTravel } from '@japa/runner'
import { watchEditorStorage } from '#tests/helpers/local_drafts'
import testUtils from '@adonisjs/core/services/test_utils'
import { createDraftZineForUser, setupPublishedZine } from '#tests/helpers/zine_fixtures'
import { UserFactory } from '#database/factories/user_factory'
import {
  createMinimalFanzineArchiveBytes,
  inspectFanzineArchive,
} from '#tests/helpers/fanzine_inspect'
import {
  openPageCacheEditor,
  prepareEnglishEditor,
  prepareCloudEditor,
  disconnectEditor,
  evictOfflineFiles,
  evictStarter,
  serveOfflineBuild,
  waitForAppServiceWorker,
} from '#tests/helpers/pwa'

test.group('Fanzines PWA and offline support', (group) => {
  group.setup(() => serveOfflineBuild())
  group.each.setup(() => testUtils.db().truncate())

  test('previews a local font when the asset server becomes unreachable', async (ctx) => {
    const user = await UserFactory.create()
    await ctx.browserContext.initiateSession({ domain: process.env.HOST })
    await ctx.browserContext.loginAs(user)
    // Keep the signed-in page, but load the staged client instead of Vite's development modules.
    const { script } = JSON.parse(readFileSync(app.publicPath('assets/offline.json'), 'utf8'))
    await ctx.browserContext.route('**/inertia/app.ts*', (network) =>
      network.fulfill({ status: 302, headers: { location: '/assets/' + script } })
    )
    const page = await prepareEnglishEditor(ctx)
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    await page.getByRole('button', { name: 'My fonts', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'My fonts', exact: true })
    await page.assertVisible(
      dialog.getByText('No fonts yet. Choose a file to preview it here.', { exact: true })
    )

    // A server outage leaves navigator.onLine true. A browser offline event closes the library.
    await ctx.browserContext.route('**/assets/**', (network) => network.abort('connectionfailed'))
    await dialog
      .getByLabel('Choose fonts', { exact: true })
      .setInputFiles(app.makePath('tests/fixtures/fonts/NotoSansThaana-Regular.ttf'))
    await page.assertVisible(dialog.getByText('ހށނރބޅކއވމފދ', { exact: true }))
  })

  test('prepares an anonymous offline editor from a cloud fanzine alone', async (ctx) => {
    timeTravel('31 days')
    const databases = await watchEditorStorage(ctx.browserContext)
    const cloud = await prepareCloudEditor(ctx)

    const reconnect = await disconnectEditor(ctx)
    const fresh = await ctx.visit(ctx.route('editor', [], { qs: { source: 'pwa' } }))
    const title = fresh.getByTestId('editor-title-input')
    await fresh.assertInputValue(title, '')
    await title.fill('Independent copy')
    await reconnect()
    await fresh.getByRole('button', { name: 'Save', exact: true }).click()
    await fresh.assertVisible(
      fresh.getByRole('menuitem', { name: 'Sign in to save to cloud', exact: true })
    )
    await cloud.assertInputValue(cloud.getByTestId('editor-title-input'), 'Private cover')
    await fresh.assertInputValue(title, 'Independent copy')
    ctx.assert.isEmpty(databases)
  })

  test('saves a separate cloud copy on explicit {action} after an offline launch')
    .with([{ action: 'Sign in to save to cloud' }, { action: 'Share' }])
    .run(async (ctx, { action }) => {
      useFakeDisk()
      const original = await prepareCloudEditor(ctx)
      const reconnect = await disconnectEditor(ctx)
      const fresh = await ctx.visit(ctx.route('editor', [], { qs: { source: 'pwa' } }))
      const title = fresh.getByTestId('editor-title-input')
      await title.fill('Independent copy')
      await fresh.getByRole('button', { name: 'Text', exact: true }).first().click()
      await fresh.getByLabel('Edit the zine text', { exact: true }).fill('Created offline')
      await reconnect()
      if (action === 'Share') await fresh.getByTestId('editor-file-menu').click()
      else await fresh.getByRole('button', { name: 'Save', exact: true }).click()
      await fresh.getByRole('menuitem', { name: action, exact: true }).click()
      if (action === 'Share') {
        await fresh.getByRole('button', { name: 'Sign in to save and share', exact: true }).click()
      }
      await fresh.assertPathMatches(/^\/en\/zines\/\d+\/edit$/)
      ctx.assert.notEqual(fresh.url(), original.url())
      if (action === 'Share') {
        await fresh.assertVisible(
          fresh.getByRole('dialog', { name: 'Share digital fanzine', exact: true })
        )
      }
      await fresh.reload()
      await fresh.assertInputValue(title, 'Independent copy')
      await original.reload()
      await original.assertInputValue(original.getByTestId('editor-title-input'), 'Private cover')
    })

  test('reopens an edited offline starter with its photos in another fresh tab', async (ctx) => {
    await prepareEnglishEditor(ctx)
    await disconnectEditor(ctx)
    const page = await ctx.visit(
      ctx.route('localized.editor', { locale: 'en' }, { qs: { template: 'photo-zine' } })
    )
    await page.assertVisible(page.getByText('8 of 8 pages', { exact: true }))
    await page.getByTestId('editor-title-input').fill('Offline photos')
    const [download] = await Promise.all([page.waitForEvent('download'), downloadByShortcut(page)])
    const path = await download.path()
    const archive = inspectFanzineArchive(path)
    ctx.assert.isTrue(archive.allHashesValid)
    ctx.assert.isAtLeast(archive.assetPaths.length, 2)
    const reopened = await ctx.visit(ctx.route('editor', [], { qs: { source: 'pwa-shortcut' } }))
    await reopened.assertInputValue(reopened.getByTestId('editor-title-input'), '')
    await reopened.getByTestId('fanzine-file-input').setInputFiles({
      name: download.suggestedFilename(),
      mimeType: 'application/zip',
      buffer: readFileSync(path),
    })
    await reopened.assertVisible(reopened.getByText('Opened Offline photos', { exact: true }))
    await reopened.assertVisible(reopened.getByText('8 of 8 pages', { exact: true }))

    await reopened.getByTestId('active-page').click()
    const cover = reopened.getByRole('img', { name: 'photo-sunlit.webp', exact: true })
    await reopened.assertVisible(cover)
    await cover.evaluate((img) => (img as { decode(): Promise<void> }).decode())

    await reopened.getByRole('button', { name: 'Page 1', exact: true }).click()
    await reopened.getByTestId('active-page').click()
    const street = reopened.getByRole('img', { name: 'photo-street.webp', exact: true })
    await reopened.assertVisible(street)
    await street.evaluate((img) => (img as { decode(): Promise<void> }).decode())
  })

  test('keeps Spanish starter links in Spanish after preparing in English', async (ctx) => {
    await prepareEnglishEditor(ctx)
    await ctx.browserContext.setOffline(true)
    const page = await ctx.visit(ctx.route('editor', [], { qs: { template: 'photo-zine' } }))
    await page.assertVisible(page.getByText('8 de 8 páginas', { exact: true }))
  })

  test('labels the page thumbnails in the requested language offline', async (ctx) => {
    await prepareEnglishEditor(ctx)
    await ctx.browserContext.setOffline(true)
    const page = await ctx.visit(ctx.route('localized.editor', { locale: 'fr' }))
    await page.setViewportSize({ width: 390, height: 844 })
    await page.assertVisible(page.getByRole('button', { name: 'Couverture', exact: true }))
    await page.assertVisible(page.getByRole('button', { name: 'Quatrième', exact: true }))
  })

  test('loads the chosen web fonts for a French starter offline', async (ctx) => {
    await prepareEnglishEditor(ctx)
    await ctx.browserContext.setOffline(true)
    const [font, page] = await Promise.all([
      ctx.browserContext.waitForEvent('response', {
        predicate: (response) =>
          response.request().resourceType() === 'font' && response.url().includes('/anton-latin-'),
        timeout: 10000,
      }),
      ctx.visit(
        ctx.route('localized.editor', { locale: 'fr' }, { qs: { template: 'collage-punk' } })
      ),
    ])
    await page.assertVisible(page.getByText('8 sur 8 pages', { exact: true }))
    ctx.assert.equal(font.status(), 200)
    ctx.assert.isTrue(font.fromServiceWorker())
  })

  test('explains an evicted starter image instead of opening a broken editor', async (ctx) => {
    await evictStarter(ctx)
    const fresh = await ctx.visit(
      ctx.route('localized.editor', { locale: 'en' }, { qs: { template: 'photo-zine' } })
    )
    await fresh.assertVisible(
      fresh.getByText(
        'The editor needs an internet connection to prepare for first use or replace files your browser removed.',
        { exact: true }
      )
    )
  })

  test('keeps the installed app language when a prepared starter image is evicted', async (ctx) => {
    await evictStarter(ctx)
    const fresh = await ctx.visit(ctx.route('editor', [], { qs: { source: 'pwa-file' } }))
    await fresh.assertVisible(fresh.getByRole('button', { name: 'Try again', exact: true }))
  })

  test('explains a missing editor in French after the browser evicts all cached files', async (ctx) => {
    const page = await prepareEnglishEditor(ctx)
    await disconnectEditor(ctx)
    await evictOfflineFiles(page)
    const fresh = await ctx.visit(ctx.route('localized.editor', { locale: 'fr' }))
    await fresh.assertVisible(
      fresh.getByText(
        'L’éditeur a besoin d’une connexion pour la première utilisation ou pour récupérer les fichiers supprimés par le navigateur.',
        { exact: true }
      )
    )
  })

  test('restores the offline fold guide when the editor is prepared again after eviction', async (ctx) => {
    const page = await prepareEnglishEditor(ctx)
    await evictOfflineFiles(page)
    const restored = await prepareEnglishEditor(ctx)
    await disconnectEditor(ctx)
    const type = await restored.evaluate(async () => {
      const guide = await fetch('/images/fold-guide-en.webp')
      return guide.headers.get('content-type')
    })
    ctx.assert.equal(type, 'image/webp')
  })

  test('keeps the installed editor language through an update in an unprefixed tab', async (ctx) => {
    const initial = await prepareEnglishEditor(ctx)
    await ctx.browserContext.setOffline(true)
    const launch = ctx.route('editor', [], { qs: { source: 'pwa' } })
    const installed = await ctx.visit(launch)
    await installed.assertVisible(installed.getByLabel('Fanzine title', { exact: true }))
    await initial.close()
    await ctx.browserContext.setOffline(false)
    // Install a new worker while the installed window is the only editor still open.
    await installed.evaluate(async () => {
      const { serviceWorker } = globalThis.navigator as unknown as {
        serviceWorker: {
          register(url: string): Promise<{ installing: (EventTarget & { state: string }) | null }>
        }
      }
      const { installing } = await serviceWorker.register('/sw.js?update')
      if (!installing) throw new Error('No worker update started')
      await new Promise<void>((resolve, reject) => {
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed') resolve()
          if (installing.state === 'redundant') reject(new Error('Worker installation failed'))
        })
      })
    })
    await installed.close()
    await ctx.browserContext.setOffline(true)
    const updated = await ctx.visit(launch)
    await updated.assertVisible(updated.getByLabel('Fanzine title', { exact: true }))
  })

  test('offers a working retry when the offline messages fail to load', async (ctx) => {
    await ctx.browserContext.route('**/assets/offline-messages.js', (request) => request.abort())
    const home = await ctx.visit(ctx.route('home'))
    await waitForAppServiceWorker(home)
    await disconnectEditor(ctx)
    const page = await ctx.visit(ctx.route('editor'))
    await page.assertVisible(
      page.getByText('Esta página no está disponible sin conexión.', { exact: true })
    )
    await Promise.all([
      page.waitForEvent('load', { timeout: 5000 }),
      page.getByRole('button', { name: 'Reintentar', exact: true }).click(),
    ])
  })

  test('uses the local font when an open editor loses its connection', async (ctx) => {
    const page = await prepareEnglishEditor(ctx)
    await disconnectEditor(ctx)
    await page.getByRole('button', { name: 'Text', exact: true }).first().click()
    await page.getByLabel('Edit the zine text', { exact: true }).fill('Printed offline')
    const [font] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().resourceType() === 'font' && response.url().includes('/anton-latin-'),
        { timeout: 5000 }
      ),
      page
        .getByRole('button', { name: /^Font:/ })
        .click()
        .then(() => page.getByRole('option', { name: 'Anton', exact: true }).click()),
    ])
    ctx.assert.equal(font.status(), 200)
    ctx.assert.isTrue(font.fromServiceWorker())
  })

  test('withdraws readiness in the open tab after eviction', async (ctx) => {
    const page = await evictStarter(ctx)
    await page.getByTestId('editor-file-menu').click()
    await page.assertVisible(
      page.getByText('Connect and reopen the editor to prepare it for offline use.', {
        exact: true,
      })
    )
  })

  test('exports a real {format} from the illustrated house starter offline')
    .with([
      { format: 'Print & fold (A4)', action: 'Download A4 PDF', pages: 1 },
      { format: 'Digital PDF', action: 'Download digital PDF', pages: 8 },
      { format: 'Social carousel (ZIP)', action: 'Download ZIP (5 PNG)', pages: 5 },
    ])
    .run(async (ctx, { format, action, pages }) => {
      await prepareEnglishEditor(ctx)
      await ctx.browserContext.setOffline(true)
      const page = await ctx.visit(
        ctx.route('localized.editor', { locale: 'en' }, { qs: { template: 'house' } })
      )
      await page.assertVisible(page.getByText('8 of 8 pages', { exact: true }))
      await page.getByRole('button', { name: 'Review', exact: true }).click()
      await page.getByRole('radio', { name: format, exact: true }).check()
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 90000 }),
        page.getByRole('button', { name: action, exact: true }).click(),
      ])
      const path = await download.path()
      if (format === 'Social carousel (ZIP)') {
        const archive = inspectZipPngArchive(path)
        ctx.assert.equal(archive.entryCount, pages)
        ctx.assert.isTrue(archive.entries.every(({ crcValid }) => crcValid))
        return
      }
      const pdf = inspectPdf(path)
      ctx.assert.equal(pdf.pageCount, pages)
      ctx.assert.isTrue(pdf.pages.every(({ images }) => images.length > 0))
    })

  test('keeps signed-in pages, Inertia responses and private image bytes out of offline storage', async (ctx) => {
    using disk = drive.fake('fs')
    const { owner, id, hash } = await setupImageDraft(disk)
    await ctx.browserContext.loginAs(owner.user)
    const page = await prepareEnglishEditor(ctx)
    const home = ctx.route('localized.home', { locale: 'en' })
    const editor = ctx.route('localized.editor', { locale: 'en' })
    const cloud = ctx.route('localized.zines.edit', { locale: 'en', id })
    const imagePath = ctx.route('zine_draft_assets.show', { zine_id: id, sha256: hash })
    const signedIn = await ctx.visit(home)
    await signedIn.assertVisible(signedIn.getByRole('button', { name: 'Account', exact: true }))
    const [visit] = await Promise.all([
      signedIn.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === editor && response.headers()['x-inertia'] === 'true',
        { timeout: 10000 }
      ),
      signedIn.getByRole('link', { name: 'Make my zine', exact: true }).click(),
    ])
    ctx.assert.include(await visit.text(), owner.user.email)
    await page.reload()
    await page.assertVisible(page.getByTestId('editor-file-menu'))
    const privatePage = await ctx.visit(cloud)
    await privatePage.assertText(privatePage.getByTestId('cloud-save-status'), 'Saved')
    const result = await page.evaluate(
      async ({ image, email }) => {
        const storage = (
          globalThis as unknown as {
            caches: {
              keys(): Promise<string[]>
              open(
                name: string
              ): Promise<{ keys(): Promise<Request[]>; match(key: Request): Promise<Response> }>
            }
          }
        ).caches
        const photo = await fetch(image)
        const leaked = []
        for (const name of await storage.keys()) {
          const cache = await storage.open(name)
          for (const key of await cache.keys()) {
            const value = await cache.match(key)
            const type = value.headers.get('Content-Type') || ''
            const text = /html|json/.test(type) ? await value.text() : ''
            if (
              value.headers.has('X-Inertia') ||
              key.url.includes('/zines/') ||
              text.includes(email)
            )
              leaked.push(key.url)
          }
        }
        return { photo: photo.status, leaked }
      },
      { image: imagePath, email: owner.user.email }
    )
    ctx.assert.deepEqual(result, { photo: 200, leaked: [] })
  })

  test('explains first use in Portuguese when only the home page has been visited', async (ctx) => {
    const page = await ctx.visit(ctx.route('localized.home', { locale: 'pt-br' }))
    await waitForAppServiceWorker(page)
    await ctx.browserContext.setOffline(true)
    const fresh = await ctx.visit(ctx.route('localized.editor', { locale: 'pt-br' }))
    await fresh.assertVisible(
      fresh.getByText(
        'O editor precisa de conexão para preparar o primeiro uso ou recuperar arquivos removidos pelo navegador.',
        { exact: true }
      )
    )
  })

  test('keeps a permitted Remix downloadable when the editor cannot be reached', async (ctx) => {
    const { publication } = await setupPublishedZine({ allowDownloadFanzine: true })
    await prepareEnglishEditor(ctx)
    const reader = ctx.route('published_zines.show', { publicId: publication.publicId })
    const page = await ctx.visit(reader)
    await page.assertVisible(page.getByTestId('reader-page-front-cover'))
    await disconnectEditor(ctx)
    await page.getByRole('button', { name: 'Remix', exact: true }).click()
    const alert = page.getByRole('alert')
    await page.assertVisible(alert.getByRole('button', { name: 'Download .fanzine', exact: true }))
    await page.assertPath(reader)
  })

  test('an offline reload during Remix offers to open a downloaded file', async (ctx) => {
    await prepareEnglishEditor(ctx)
    await disconnectEditor(ctx)
    const page = await ctx.visit(
      ctx.route('localized.editor', { locale: 'en' }, { qs: { source: 'remix' } })
    )
    const recovery = page.getByRole('alert').filter({ hasText: 'Remix' })
    await page.assertVisible(recovery.getByRole('button', { name: 'Open .fanzine…', exact: true }))
  })

  test('launches an offline starter link from an open signed-in page as a guest', async (ctx) => {
    await ctx.browserContext.loginAs(await UserFactory.create())
    await prepareEnglishEditor(ctx)
    const page = await ctx.visit(ctx.route('localized.home', { locale: 'en' }))
    await page.assertVisible(page.getByRole('button', { name: 'Account', exact: true }))
    await ctx.browserContext.setOffline(true)
    await page.getByRole('link', { name: 'Photo zine Photo', exact: true }).click({ timeout: 5000 })
    await page.assertVisible(page.getByText('8 of 8 pages', { exact: true }))
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
  })

  test('a network failure with an online signal does not sign the cloud tab out', async (ctx) => {
    const cloud = await prepareCloudEditor(ctx)
    // The device is still connected to Wi-Fi but the editor request cannot reach the server.
    await ctx.browserContext.route(ctx.route('sessions.show'), (network) =>
      network.abort('connectionfailed')
    )
    await ctx.browserContext.route(ctx.route('localized.editor', { locale: 'en' }), (network) =>
      network.abort('connectionfailed')
    )
    const page = await ctx.visit(ctx.route('localized.editor', { locale: 'en' }))
    const title = page.getByTestId('editor-title-input')
    await title.fill('Offline copy', { timeout: 5000 })
    await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    await ctx.browserContext.setOffline(true)
    await cloud.assertVisible(cloud.getByTestId('editor-title-input'))
    await cloud.assertText(
      cloud.getByTestId('cloud-save-status'),
      'Offline · Changes only in this tab'
    )
    await cloud.assertInputValue(cloud.getByTestId('editor-title-input'), 'Private cover')
  })

  test('a cached public page cannot sign an open cloud editor out during an outage', async (ctx) => {
    const cloud = await prepareCloudEditor(ctx)
    const home = ctx.route('localized.home', { locale: 'en' })
    const page = await ctx.visit(home)
    await page.assertVisible(page.getByRole('button', { name: 'Account', exact: true }))
    await ctx.browserContext.route(ctx.route('sessions.show'), (network) =>
      network.abort('connectionfailed')
    )
    await ctx.browserContext.route(home, (network) => network.abort('connectionfailed'))
    await page.reload()
    await page.assertVisible(page.getByRole('link', { name: 'Log in', exact: true }))
    await ctx.browserContext.setOffline(true)
    await page.assertVisible(page.getByText("You're offline", { exact: true }))
    await cloud.assertVisible(cloud.getByTestId('editor-title-input'))
  })

  test('withholds readiness if the network returns a sign-in page instead of a starter image', async (ctx) => {
    // A captive portal can return 200 even though the asset never reached the browser.
    await ctx.browserContext.route('**/images/templates/photo-sunlit.webp', (network) =>
      network.fulfill({ contentType: 'text/html', body: '<h1>Connect to Wi-Fi</h1>' })
    )
    const page = await ctx.visit(ctx.route('localized.editor', { locale: 'en' }))
    await waitForAppServiceWorker(page)
    await page.getByTestId('editor-file-menu').click()
    await page.assertVisible(
      page.getByText('Connect and reopen the editor to prepare it for offline use.', {
        exact: true,
      })
    )
  })

  test('prepares from a cloud-only editor visit with a {state} worker')
    .with([{ state: 'newly installing' }, { state: 'previously waiting' }])
    .run(async (ctx, { state }) => {
      const owner = await UserFactory.create()
      const { id } = await createDraftZineForUser(owner, 'Private cover')
      await ctx.browserContext.initiateSession({ domain: process.env.HOST })
      await ctx.browserContext.loginAs(owner)
      // An older installed worker has no offline editor protocol.
      await ctx.browserContext.route('**/sw.js?previous', (network) =>
        network.fulfill({
          contentType: 'application/javascript',
          body: 'self.addEventListener("fetch", () => {})',
        })
      )
      const old = await ctx.visit('/offline.html')
      await old.evaluate(async () => {
        const worker = (
          globalThis.navigator as unknown as {
            serviceWorker: { register(url: string): Promise<unknown>; ready: Promise<unknown> }
          }
        ).serviceWorker
        await worker.register('/sw.js?previous')
        await worker.ready
      })
      await old.close()
      const home =
        state === 'previously waiting'
          ? await ctx.visit(ctx.route('localized.home', { locale: 'en' }))
          : null
      if (home) await home.assertVisible(home.getByRole('button', { name: 'Reload', exact: true }))
      const cloud = await ctx.visit(ctx.route('localized.zines.edit', { locale: 'en', id }))
      await cloud.assertVisible(cloud.getByRole('button', { name: 'Reload', exact: true }))
      await home?.close()
      await cloud.getByTestId('editor-file-menu').click()
      await cloud.assertVisible(
        cloud.getByText(
          'Save your work, then close all Fanzines tabs to finish the offline update.',
          {
            exact: true,
          }
        )
      )
      await cloud.close()
      await ctx.browserContext.setOffline(true)
      const page = await ctx.visit(ctx.route('editor', [], { qs: { source: 'pwa' } }))
      await page.assertVisible(page.getByLabel('Fanzine title', { exact: true }))
    })

  test('a second preparation of an update keeps an older tab able to export', async (ctx) => {
    await prepareEnglishEditor(ctx)
    await ctx.browserContext.setOffline(true)
    const page = await ctx.visit(ctx.route('localized.editor', { locale: 'en' }))
    await page.getByTestId('editor-title-input').fill('Before update')
    await ctx.browserContext.setOffline(false)
    ctx.cleanup(await serveOfflineBuild('updated'))
    await prepareEnglishEditor(ctx)
    await prepareEnglishEditor(ctx)
    await ctx.browserContext.setOffline(true)
    await page.getByRole('button', { name: 'Text', exact: true }).first().click()
    await page.getByLabel('Edit the zine text', { exact: true }).fill('Old tab')
    await page.getByRole('button', { name: 'Review', exact: true }).click()
    const result = Promise.race([
      page.waitForEvent('download'),
      page
        .getByRole('alert')
        .waitFor()
        .then(() => null),
    ])
    await page.getByRole('button', { name: 'Download A4 PDF', exact: true }).click()
    const download = await result
    ctx.assert.exists(download)
    ctx.assert.equal(inspectPdf(await download!.path()).pageCount, 1)
  })

  test('keeps a page-cache restoration masked offline until the owner is verified', async (ctx) => {
    const { page, session } = await openPageCacheEditor(ctx, await UserFactory.create())
    const title = page.getByTestId('editor-title-input')
    await title.fill('Private in memory')
    await saveToCloud(page)
    await page.getByText('Saved', { exact: true }).waitFor()
    // flow-allow testing.md: a full navigation in this tab is required to exercise bfcache.
    await page.goto('/offline.html')
    await session.setOffline(true)
    await page.goBack({ waitUntil: 'commit' })
    await page.getByText('Private tab locked', { exact: true }).waitFor()
    ctx.assert.isFalse(await title.isVisible())
    await session.setOffline(false)
    await title.waitFor()
    ctx.assert.equal(await title.inputValue(), 'Private in memory')
  })

  test('cannot reopen a visited cloud fanzine or library offline', async ({
    visit,
    route,
    browserContext,
  }) => {
    const owner = await UserFactory.create()
    const draft = await createDraftZineForUser(owner, 'Private cover')
    await browserContext.loginAs(owner)
    const library = route('localized.zines.index', { locale: 'en' })
    const editor = route('localized.zines.edit', { locale: 'en', id: draft.id })
    const page = await visit(library)
    await waitForAppServiceWorker(page)
    await page.reload()
    await page.assertVisible(page.getByRole('heading', { name: 'Private cover', exact: true }))
    const cloud = await visit(editor)
    await cloud.assertText(cloud.getByTestId('cloud-save-status'), 'Saved')
    await browserContext.setOffline(true)
    await cloud.reload({ waitUntil: 'domcontentloaded' })
    await cloud.assertVisible(cloud.getByRole('heading', { name: "You're offline", exact: true }))
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.assertVisible(page.getByRole('heading', { name: "You're offline", exact: true }))
  })

  test('defers an app update while only the title is edited', async ({
    browserContext,
    visit,
    route,
  }) => {
    // The browser reports an installed update waiting for the current tab.
    await browserContext.addInitScript(() => {
      const registration = Object.assign(new EventTarget(), { waiting: new EventTarget() })
      Object.defineProperty(navigator, 'serviceWorker', {
        value: Object.assign(new EventTarget(), {
          controller: new EventTarget(),
          register: async () => registration,
        }),
      })
    })
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const reload = page.getByRole('button', { name: 'Reload', exact: true })
    await page.assertVisible(reload)
    await page.getByLabel('Fanzine title', { exact: true }).fill('Not yet downloaded')
    await page.assertNotVisible(reload)
  })

  test('applies a waiting app update to a {state} editor')
    .with([{ state: 'clean' }, { state: 'newly edited' }])
    .run(async ({ browserContext, visit, route, assert }, { state }) => {
      const activate = Promise.withResolvers<void>()
      const activated = Promise.withResolvers<void>()
      await browserContext.exposeFunction('allowActivation', () => activate.promise)
      await browserContext.exposeFunction('workerActivated', () => activated.resolve())
      // The browser can take time to switch controllers after SKIP_WAITING.
      await browserContext.addInitScript(`
        const container = new EventTarget()
        const waiting = {
          async postMessage() {
            await globalThis.allowActivation()
            container.dispatchEvent(new Event('controllerchange'))
            await globalThis.workerActivated()
          }
        }
        Object.defineProperty(navigator, 'serviceWorker', {
          value: Object.assign(container, {
            controller: new EventTarget(),
            register: async () => Object.assign(new EventTarget(), {waiting}),
          })
        })
      `)
      const page = await visit(route('localized.editor', { locale: 'en' }))
      const title = page.getByLabel('Fanzine title', { exact: true })
      await page.assertVisible(title)
      await page.getByRole('button', { name: 'Reload', exact: true }).click()
      if (state === 'clean') {
        const reload = page.waitForEvent('load', { timeout: 10000 })
        activate.resolve()
        await reload
        await page.assertVisible(title)
        return
      }
      const warnings: string[] = []
      page.on('dialog', (warning) => {
        warnings.push(warning.type())
        return warning.dismiss()
      })
      await title.fill('After the update request')
      activate.resolve()
      await activated.promise
      await page.assertInputValue(title, 'After the update request')
      assert.isEmpty(warnings)
    })

  test('shows and dismisses the offline notice when connectivity changes', async ({
    visit,
    route,
    browserContext,
    cleanup,
  }) => {
    cleanup(async () => {
      await browserContext.setOffline(false)
    })

    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.assertVisible(page.getByRole('heading', { name: 'Zine editor', exact: true }))

    await browserContext.setOffline(true)
    await page.assertVisible(page.getByText("You're offline", { exact: true }))

    await browserContext.setOffline(false)
    await page.assertNotVisible(page.getByText("You're offline", { exact: true }))
  })

  test('reloads a visited localized page offline through the app-registered service worker', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const page = await visit(route('localized.home', { locale: 'en' }))
    await waitForAppServiceWorker(page)

    await page.reload()
    await page.assertVisible(page.getByRole('link', { name: 'Make my zine', exact: true }))

    await browserContext.setOffline(true)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.assertVisible(page.getByRole('link', { name: 'Make my zine', exact: true }))

    const coverCurrentSrc = await page
      .getByAltText('Sunlit classic doorway', { exact: true })
      .evaluate((element) => (element as { currentSrc: string }).currentSrc)
    const coverStatus = await page.evaluate(async (assetUrl: string) => {
      const res = await fetch(assetUrl)
      return res.status
    }, coverCurrentSrc)
    assert.equal(coverStatus, 200)
  })

  test('serves the localized offline fallback for an uncached route when offline', async ({
    visit,
    route,
    browserContext,
  }) => {
    const page = await visit(route('localized.home', { locale: 'en' }))
    await waitForAppServiceWorker(page)

    await browserContext.setOffline(true)

    const offlinePage = await visit(route('localized.sessions.create', { locale: 'en' }))
    await offlinePage.assertVisible(
      offlinePage.getByRole('heading', { name: "You're offline", exact: true })
    )
    await offlinePage.assertVisible(
      offlinePage.getByRole('button', { name: 'Try again', exact: true })
    )
  })

  test('caches visited public routes and images offline without caching visited login pages', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const page = await visit(route('localized.privacy', { locale: 'en' }))
    await waitForAppServiceWorker(page)

    await page.reload()
    await page.assertVisible(page.getByRole('heading', { level: 1 }))

    // flow-allow testing.md: exercise successive full navigations in the controlled tab.
    await page.goto(route('localized.sessions.create', { locale: 'en' }))
    await page.assertVisible(
      page.getByRole('button', { name: 'Continue with Google', exact: true })
    )

    await page.goto(route('localized.editor', { locale: 'en' }))
    await page.getByTestId('editor-file-menu').click()
    await page.assertVisible(page.getByText('Ready for offline editing', { exact: true }))

    await browserContext.setOffline(true)

    const guideImageStatus = await page.evaluate(async () => {
      const response = await fetch('/images/fold-guide-en.webp')
      return response.status
    })
    assert.equal(guideImageStatus, 200)

    await page.goto(route('localized.editor', { locale: 'en' }), {
      waitUntil: 'domcontentloaded',
    })
    await page.assertVisible(page.getByRole('heading', { name: 'Zine editor', exact: true }))

    await page.goto(route('localized.privacy', { locale: 'en' }), {
      waitUntil: 'domcontentloaded',
    })
    await page.assertVisible(page.getByRole('heading', { level: 1 }))

    await page.goto(route('localized.sessions.create', { locale: 'en' }), {
      waitUntil: 'domcontentloaded',
    })
    await page.assertVisible(page.getByRole('heading', { name: "You're offline", exact: true }))
  })

  test('clears cached authenticated pages on logout so stale signed-in content does not appear offline', async ({
    assert,
    visit,
    route,
    browserContext,
  }) => {
    const user = await UserFactory.create()
    await browserContext.loginAs(user)

    const page = await visit(route('localized.home', { locale: 'en' }))
    await waitForAppServiceWorker(page)

    await page.reload()
    await page.assertVisible(page.getByRole('button', { name: 'Account', exact: true }))

    // Simulate a previous release retaining a signed-in response on this device.
    const path = route('localized.home', { locale: 'en' })
    await page.evaluate(async (url) => {
      const storage = (
        globalThis as unknown as {
          caches: {
            open(name: string): Promise<{ put(path: string, value: Response): Promise<void> }>
          }
        }
      ).caches
      const old = await storage.open('fanzines-pages-v4')
      await old.put(url, await fetch(url))
    }, path)

    await page.getByRole('button', { name: 'Account', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Log out', exact: true }).click()
    await page.assertVisible(page.getByRole('link', { name: 'Log in', exact: true }))

    const cached = await page.evaluate(async () => {
      const storage = (globalThis as unknown as { caches: { keys(): Promise<string[]> } }).caches
      return storage.keys()
    })
    assert.notInclude(cached, 'fanzines-pages-v4')
    await browserContext.setOffline(true)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.assertNotVisible(page.getByRole('button', { name: 'Account', exact: true }))
    await page.assertVisible(page.getByRole('heading', { name: "You're offline", exact: true }))
  })

  test('does not replay the logout flash message on subsequent offline visits', async ({
    visit,
    route,
    browserContext,
  }) => {
    const user = await UserFactory.create()
    await browserContext.loginAs(user)

    const page = await visit(route('localized.home', { locale: 'en' }))
    await waitForAppServiceWorker(page)

    await page.getByRole('button', { name: 'Account', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Log out', exact: true }).click()
    await page.assertVisible(page.getByText('You have been logged out.', { exact: true }))

    await page.reload()
    await page.assertVisible(page.getByRole('link', { name: 'Log in', exact: true }))
    await page.assertNotVisible(page.getByText('You have been logged out.', { exact: true }))

    await browserContext.setOffline(true)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.assertVisible(page.getByRole('link', { name: 'Log in', exact: true }))
    await page.assertNotVisible(page.getByText('You have been logged out.', { exact: true }))
  })

  test('opens a device file via the installed app action in a fresh offline tab', async (ctx) => {
    await prepareEnglishEditor(ctx)
    await ctx.browserContext.setOffline(true)
    const archiveBytes = createMinimalFanzineArchiveBytes({
      title: 'OS Launch Zine',
      coverText: 'Opened from OS',
    })

    await ctx.browserContext.addInitScript(`
      Object.defineProperty(globalThis, 'launchQueue', {
        configurable: true,
        writable: true,
        value: {
          setConsumer(consumer) {
            consumer({
              files: [
                {
                  async getFile() {
                    return new File(
                      [new Uint8Array(${JSON.stringify(archiveBytes)})],
                      'launched.fanzine',
                      { type: 'application/vnd.fanzines+zip' }
                    )
                  },
                },
              ],
            })
          },
        },
      })
    `)

    const page = await ctx.visit(ctx.route('editor', [], { qs: { source: 'pwa-file' } }))
    await page.assertQueryString({ source: 'pwa-file' })
    await page.assertVisible(page.getByText('Opened OS Launch Zine', { exact: true }))
    await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
  })
})
