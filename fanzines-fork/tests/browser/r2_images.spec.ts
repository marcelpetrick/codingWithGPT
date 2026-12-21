import { saveFile } from '#tests/helpers/save_menu'
import { setupImageDraft, setupOwnedImage, serveTestImage } from '#tests/helpers/r2_images'
import { UserFactory } from '#database/factories/user_factory'
import Role from '#models/role'
import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import drive from '@adonisjs/drive/services/main'
import limiter from '@adonisjs/limiter/services/main'
import { library } from '#tests/helpers/image_quota'
import { TINY_PNG_BYTES } from '#tests/helpers/zine_fixtures'
import { inspectPdf } from '#tests/helpers/pdf_inspect'
import { inspectFanzineArchive } from '#tests/helpers/fanzine_inspect'
import { captureBrowserAnalytics } from '#tests/helpers/browser_analytics'

test.group('R2 images', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => () => limiter.clear(['memory']))

  test('renews access through the owner route when a signed library cover expires', async ({
    browserContext,
    visit,
    route,
    assert,
  }) => {
    using disk = drive.fake('fs')
    const owner = await library()
    const cover = new Blob([TINY_PNG_BYTES], { type: 'image/png' })
    const saved = await owner.save(undefined, undefined, 1, undefined, cover)
    const {
      data: { id, coverUrl },
    } = (await saved.json()) as { data: { id: number; coverUrl: string } }
    const record = await owner.user.related('zines').query().where('id', id).firstOrFail()
    disk.assertExists(record.coverKey!)
    using r2 = drive.fake('r2')
    const bucket = await serveTestImage(r2, record.coverKey!, true)
    await browserContext.initiateSession({ domain: process.env.HOST })
    await browserContext.loginAs(owner.user)
    const [direct, fallback, renewed] = await Promise.all([
      browserContext.waitForEvent('response', {
        predicate: (res) => new URL(res.url()).origin === bucket.origin && res.status() === 403,
        timeout: 10000,
      }),
      browserContext.waitForEvent('response', {
        predicate: (res) => res.url().endsWith(coverUrl),
        timeout: 10000,
      }),
      browserContext.waitForEvent('response', {
        predicate: (res) => new URL(res.url()).origin === bucket.origin && res.status() === 200,
        timeout: 10000,
      }),
      visit(route('localized.zines.index', { locale: 'en' })),
    ])
    assert.equal(direct.status(), 403)
    assert.equal(fallback.status(), 302)
    assert.equal(renewed.status(), 200)
  })

  test('exports an editable zine when the R2 link {$self}')
    .with([
      'works',
      'expires before export',
      'fails during image loading',
      'expires for a fanzine with its own image',
      'is reused after Save as new copy',
    ] as const)
    .run(async ({ browserContext, visit, route, assert }, scenario) => {
      using disk = drive.fake('fs')
      const shared = await setupImageDraft(disk)
      const { owner } = shared
      const independent = scenario === 'expires for a fanzine with its own image'
      const { id, hash, storageKey } = independent ? await setupOwnedImage(owner) : shared
      using r2 = drive.fake('r2')
      const bucket = await serveTestImage(
        r2,
        storageKey,
        independent || scenario === 'fails during image loading'
      )
      await browserContext.initiateSession({ domain: process.env.HOST })
      await browserContext.loginAs(owner.user)
      const path = route('zine_draft_assets.show', { zine_id: id, sha256: hash })
      if (scenario === 'works') {
        await browserContext.route(path, (request) => request.abort())
      }
      const direct = browserContext.waitForEvent('request', {
        predicate: (request) => new URL(request.url()).origin === bucket.origin,
        timeout: 15000,
      })
      const [request, page] = await Promise.all([
        direct,
        visit(route('localized.zines.edit', { locale: 'en', id })),
      ])
      assert.equal(new URL(request.url()).pathname, '/test-images/' + storageKey)
      await page.setViewportSize({ width: 1280, height: 800 })
      await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
      if (scenario === 'expires before export') bucket.expire()
      if (scenario === 'is reused after Save as new copy') {
        // The copy still owns the same photo. Only the app's redirect is unavailable.
        await page.route('**/zines/*/assets/*', (asset) => asset.abort())
        await page.getByTestId('editor-file-menu').click()
        await page.getByRole('menuitem', { name: 'Save as new copy', exact: true }).click()
        await page.assertVisible(page.getByText('Cloud version created', { exact: true }))
      }
      const download = await saveFile(page, 15000)
      const archive = inspectFanzineArchive(await download.path())
      assert.deepEqual(archive.assetPaths, [`assets/${hash}.png`])
      assert.isTrue(archive.allHashesValid)
      assert.isNotNull(archive.previewPath)
      assert.notInclude(JSON.stringify(archive.document), bucket.origin)
    })

  test('renews an expired R2 photo and exports it with PostHog tracing enabled', async ({
    browserContext,
    visit,
    route,
    assert,
  }) => {
    using disk = drive.fake('fs')
    const { owner, id, hash, storageKey } = await setupImageDraft(disk)
    using r2 = drive.fake('r2')
    const bucket = await serveTestImage(r2, storageKey, true)
    await browserContext.initiateSession({ domain: process.env.HOST })
    await browserContext.loginAs(owner.user)
    const { received } = await captureBrowserAnalytics(browserContext)
    // The test proxy captures events locally. Serve the SDK's real tracing extension too.
    await browserContext.route('**/tracing-headers.js*', (script) =>
      script.fulfill({ path: app.makePath('node_modules/posthog-js/dist/tracing-headers.js') })
    )
    // Open the editor through Inertia so tracing is active before the first image request.
    const page = await visit(route('localized.zines.index', { locale: 'en' }))
    await page.setViewportSize({ width: 1280, height: 800 })
    await received('$pageview')
    const path = route('zine_draft_assets.show', { zine_id: id, sha256: hash })
    const [navigation, renewal] = await Promise.all([
      page.waitForRequest(route('localized.zines.edit', { locale: 'en', id }), { timeout: 10000 }),
      page.waitForRequest(path, { timeout: 10000 }),
      page.getByTestId(`zine-card-${id}`).getByRole('heading').getByRole('link').click(),
    ])
    assert.isNotEmpty(navigation.headers()['x-posthog-session-id'])
    assert.notExists(renewal.headers()['x-posthog-session-id'])
    const download = await saveFile(page, 10000)
    const archive = inspectFanzineArchive(await download.path())
    // The browser follows the redirect. Check both reads at the bucket, including CORS failures.
    assert.equal(bucket.reads[0]?.status, 403)
    assert.equal(bucket.reads.at(-1)?.status, 200)
    assert.isFalse(bucket.reads.some((read) => read.traced))
    assert.deepEqual(archive.assetPaths, [`assets/${hash}.png`])
    assert.isTrue(archive.allHashesValid)
  })

  test('exports the original cloud photo when storage goes offline after review', async ({
    browserContext,
    visit,
    route,
    assert,
  }) => {
    using disk = drive.fake('fs')
    const { owner, id, hash, storageKey } = await setupImageDraft(disk)
    using r2 = drive.fake('r2')
    const bucket = await serveTestImage(r2, storageKey)
    await browserContext.initiateSession({ domain: process.env.HOST })
    await browserContext.loginAs(owner.user)
    const page = await visit(route('localized.zines.edit', { locale: 'en', id }))
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page.assertVisible(page.getByTestId('sheet-preview').locator('img'))
    bucket.expire()
    const path = route('zine_draft_assets.show', { zine_id: id, sha256: hash })
    await page.route(path, (request) => request.abort())
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 10000 }),
      page.getByRole('button', { name: 'Save editable .fanzine', exact: true }).click(),
    ])
    const archive = inspectFanzineArchive(await download.path())
    assert.isTrue(archive.allHashesValid)
    assert.deepEqual(archive.assetPaths, [`assets/${hash}.png`])
  })

  test('downloads a published {$self} directly from R2 as a guest')
    .with(['PDF', 'editable zine'] as const)
    .run(async ({ visit, browserContext, route, assert }, format) => {
      using disk = drive.fake('fs')
      const { owner, id, hash, storageKey } = await setupImageDraft(disk)
      const form = new FormData()
      form.append('allowDownloadFanzine', 'true')
      const published = await owner.publish(id, form)
      const {
        data: { publicId },
      } = (await published.json()) as { data: { publicId: string } }
      using r2 = drive.fake('r2')
      const bucket = await serveTestImage(r2, storageKey)
      const path = route('published_zine_assets.show', { publicId, sha256: hash })
      await browserContext.route(path, (request) => request.abort())
      const page = await visit(route('published_zines.show', { publicId }))
      await page.setViewportSize({ width: 1280, height: 800 })
      if (format === 'PDF') {
        await page.getByTestId('reader-print-pdf-btn').click()
        const [print] = await Promise.all([
          page.waitForEvent('download', { timeout: 15000 }),
          page
            .getByRole('dialog')
            .getByRole('button', { name: 'Download PDF', exact: true })
            .click(),
        ])
        const pdf = inspectPdf(await print.path())
        assert.isAbove(pdf.pageCount, 0)
        assert.isNotEmpty(pdf.pages[0].images)
        return
      }
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.getByTestId('reader-download-fanzine-btn').click(),
      ])
      await page.assertVisible(
        page.getByText('Download started · Check your files', { exact: true })
      )
      const archive = inspectFanzineArchive(await download.path())
      assert.lengthOf(archive.assetPaths, 1)
      assert.isTrue(archive.allHashesValid)
      assert.isNotNull(archive.previewPath)
      assert.notInclude(JSON.stringify(archive.document), bucket.origin)
    })

  test('serves the authorized admin {$self} from R2')
    .with(['preview', 'image redirect'] as const)
    .run(async ({ visit, browserContext, route, assert }, surface) => {
      using disk = drive.fake('fs')
      const { owner } = await setupImageDraft(disk)
      const { id, hash, storageKey } = await setupOwnedImage(owner)
      const admin = await UserFactory.create()
      await admin.assignRole(await Role.ensureAdmin())
      await browserContext.initiateSession({ domain: process.env.HOST })
      await browserContext.loginAs(admin)
      using r2 = drive.fake('r2')
      const bucket = await serveTestImage(r2, storageKey)
      const path = route('admin_zine_assets.show', { zine_id: id, sha256: hash })
      if (surface === 'image redirect') {
        const refresh = await browserContext.request.get(path, { maxRedirects: 0 })
        assert.equal(refresh.status(), 302)
        assert.include(refresh.headers()['cache-control'], 'no-store')
        assert.equal(new URL(refresh.headers().location).origin, bucket.origin)
        return
      }
      await browserContext.route(path, (request) => request.abort())
      const [direct] = await Promise.all([
        browserContext.waitForEvent('response', {
          predicate: (res) => new URL(res.url()).origin === bucket.origin,
          timeout: 10000,
        }),
        visit(route('admin_zines.show', { id })),
      ])
      assert.equal(direct.status(), 200)
    })
})
