import limiter from '@adonisjs/limiter/services/main'
import ace from '@adonisjs/core/services/ace'
import MigrateZineImages from '#commands/migrate_zine_images'
import { test } from '@japa/runner'
import string from '@adonisjs/core/helpers/string'
import { DateTime } from 'luxon'
import testUtils from '@adonisjs/core/services/test_utils'
import { urlFor } from '@adonisjs/core/services/url_builder'
import drive from '@adonisjs/drive/services/main'
import { UserFactory } from '#database/factories/user_factory'
import { interceptGuestActivity } from '#tests/helpers/guest_activity'
import { library, status } from '#tests/helpers/image_quota'
import { publicationForm, setupPreviousPublication } from '#tests/helpers/publication'
import { useFakeDisk } from '#tests/helpers/drive'
import { setupLegacyImage, setupSwitchedImage } from '#tests/helpers/r2_images'
import Role from '#models/role'
import Zine from '#models/zine'
import ZineAsset from '#models/zine_asset'
import {
  grantLapsedProAnnual,
  grantProAnnual,
  seedAssetsSummingToBytes,
  seedDraftZinesForUser,
} from '#tests/helpers/entitlement_fixtures'
import { permissions } from '#start/permissions'
import { ZinePublicationStatus } from '#values/zine_publication_status'
import {
  createDraftZineForUser,
  createSampleZineDocument,
  createSolidPngBytes,
  getXsrfHeader,
  setupPublishedZine,
  TINY_PNG_BYTES,
} from '#tests/helpers/zine_fixtures'

test.group('Read-only administration', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => () => limiter.clear(['memory']))
  group.each.setup(async ({ context }) => {
    // As in the cloud autosave suite, WebKit needs a cookie domain without the port.
    await context.browserContext.initiateSession({ domain: process.env.HOST })
  })

  test('totals image storage across accounts including shared images and pending uploads', async ({
    visit,
    route,
    browserContext,
  }) => {
    useFakeDisk()
    const admin = await UserFactory.create()
    await admin.assignRole(await Role.ensureAdmin())
    const owner = await library()
    await setupLegacyImage(owner)
    await setupLegacyImage(owner)
    await owner.createImageDraft()
    await owner.upload()
    const second = await library('second@example.com')
    const { bytes } = await setupLegacyImage(second, { photo: createSolidPngBytes(1, 2, 3) })
    await browserContext.loginAs(admin)
    const page = await visit(route('admin.index'))
    await page.assertVisible(page.getByRole('heading', { name: 'Resumen', exact: true }))
    const totals = page.getByRole('definition')
    await page.assertText(totals.nth(0), '3')
    await page.assertText(totals.nth(1), '4')
    await page.assertText(totals.nth(2), '4')
    await page.assertText(totals.nth(3), `${3 * TINY_PNG_BYTES.length + bytes}B`)
  })

  test('opens the {status} catalog from its overview count')
    .with([
      { status: 'draft', label: 'Borrador privado', title: 'First draft' },
      { status: 'active', label: 'Enlace compartido', title: 'Photo walk' },
      { status: 'unpublished', label: 'Despublicado', title: 'Quiet streets' },
      { status: 'taken_down', label: 'Retirado', title: 'Night prints' },
    ])
    .run(async ({ visit, route, browserContext }, { status: filter, label, title }) => {
      const admin = await UserFactory.create()
      await admin.assignRole(await Role.ensureAdmin())
      await createDraftZineForUser(admin, 'First draft')
      await setupPublishedZine({ title: 'Photo walk' })
      const hidden = await setupPublishedZine({ title: 'Quiet streets' })
      await hidden.publication.merge({ status: ZinePublicationStatus.UNPUBLISHED }).save()
      const removed = await setupPublishedZine({ title: 'Night prints' })
      await removed.publication.merge({ status: ZinePublicationStatus.TAKEN_DOWN }).save()
      await browserContext.loginAs(admin)
      const page = await visit(route('admin.index'))
      await page.getByRole('link', { name: `${label} 1`, exact: true }).click()
      await page.assertPath(route('admin_zines.index'))
      await page.assertQueryString({ status: filter })
      await page.assertVisible(page.getByRole('table').getByText(title, { exact: true }))
      await page.assertElementsCount(page.getByRole('row'), 2)
    })

  test('explains when guest activity is not configured', async ({
    visit,
    route,
    browserContext,
  }) => {
    const admin = await UserFactory.create()
    await admin.assignRole(await Role.ensureAdmin())
    await browserContext.loginAs(admin)
    const page = await visit(route('admin.index'))
    await page.assertVisible(
      page.getByText(
        'La consulta de actividad sin iniciar sesión en PostHog no está configurada.',
        { exact: true }
      )
    )
  })

  test('shows guest activity and first edits to a directory reader', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    interceptGuestActivity()
    const reader = await UserFactory.create()
    await reader.assignRole(
      await Role.create({
        name: 'reader',
        permissions: [permissions.getKey('admin.access')],
      })
    )
    await browserContext.loginAs(reader)
    const page = await visit(route('admin.index'))
    const guest = page.getByRole('region', {
      name: 'Actividad sin iniciar sesión · Últimos 7 días',
      exact: true,
    })
    await page.assertVisible(guest.getByText('2.5MB', { exact: true }))
    await page.assertVisible(guest.getByText('Sesiones con una primera edición', { exact: true }))
    await page.assertTextContains(guest, '13:45 UTC')
    assert.deepEqual(await guest.getByRole('definition').allTextContents(), [
      '65',
      '32',
      '217',
      '14',
      '8',
      '2.5MB',
    ])
  })

  test('keeps the endpoint key and query out of the deferred response', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    interceptGuestActivity()
    const admin = await UserFactory.create()
    await admin.assignRole(await Role.ensureAdmin())
    await browserContext.loginAs(admin)
    const deferred = browserContext.waitForEvent('response', {
      predicate: (res) => res.request().headers()['x-inertia-partial-data'] === 'guestActivity',
    })
    await visit(route('admin.index'))
    const response = await deferred
    assert.equal(response.status(), 200)
    const data = await response.text()
    assert.include(data, '2.5MB')
    assert.notInclude(data, 'private-query-text')
    assert.notInclude(data, 'test-activity-key')
  })

  test('keeps the {$self} overview response private and out of search indexes')
    .with(['initial', 'deferred'] as const)
    .run(async ({ visit, route, browserContext, assert }, request) => {
      interceptGuestActivity()
      const admin = await UserFactory.create()
      await admin.assignRole(await Role.ensureAdmin())
      await browserContext.loginAs(admin)
      const path = route('admin.index')
      const pending = browserContext.waitForEvent('response', {
        predicate: (res) =>
          new URL(res.url()).pathname === path &&
          (request === 'initial'
            ? res.request().isNavigationRequest()
            : res.request().headers()['x-inertia-partial-data'] === 'guestActivity'),
      })
      await visit(path)
      const response = await pending
      assert.equal(response.status(), 200)
      assert.equal(response.headers()['cache-control'], 'private, no-store')
      assert.equal(response.headers()['x-robots-tag'], 'noindex, nofollow')
    })

  test('distinguishes zero guest exports from missing activity', async ({
    visit,
    route,
    browserContext,
  }) => {
    const endpoint = interceptGuestActivity()
    endpoint.rows = [[0, 0, 0, 0, null, null]]
    const admin = await UserFactory.create()
    await admin.assignRole(await Role.ensureAdmin())
    await browserContext.loginAs(admin)
    const page = await visit(route('admin.index'))
    await page.setViewportSize({ width: 375, height: 812 })
    const guest = page.getByRole('region', {
      name: 'Actividad sin iniciar sesión · Últimos 7 días',
      exact: true,
    })
    await page.assertElementsCount(guest.getByText('0', { exact: true }), 4)
    await page.assertElementsCount(guest.getByText('—', { exact: true }), 2)
  })

  test('can retry guest activity after a {failure} while the catalog stays available')
    .with([
      { failure: 'rate limit' },
      { failure: 'column change' },
      { failure: 'negative count' },
      { failure: 'fractional count' },
      { failure: 'missing row' },
      { failure: 'duplicate row' },
    ])
    .run(async ({ visit, route, browserContext }, { failure }) => {
      const endpoint = interceptGuestActivity()
      const healthy = structuredClone(endpoint)
      if (failure === 'rate limit') endpoint.status = 429
      if (failure === 'column change') endpoint.columns.reverse()
      if (failure === 'negative count') endpoint.rows[0][0] = -1
      if (failure === 'fractional count') endpoint.rows[0][0] = 1.5
      if (failure === 'missing row') endpoint.rows = []
      if (failure === 'duplicate row') endpoint.rows.push(endpoint.rows[0])
      const admin = await UserFactory.create()
      await admin.assignRole(await Role.ensureAdmin())
      await createDraftZineForUser(admin, 'Riso club')
      await browserContext.loginAs(admin)
      const page = await visit(route('admin.index'))
      const retry = page.getByRole('button', { name: 'Reintentar', exact: true })
      await page.assertVisible(retry)
      await page.assertVisible(page.getByRole('link', { name: 'Borrador privado 1', exact: true }))
      Object.assign(endpoint, healthy)
      await retry.click()
      await page.assertVisible(page.getByText('2.5MB', { exact: true }))
      await page.assertNotExists(retry)
    })

  test('finds a user and opens only their saved fanzines', async ({
    visit,
    route,
    browserContext,
  }) => {
    const admin = await UserFactory.merge({
      fullName: 'Admin Example',
      email: 'admin@example.org',
    }).create()
    await admin.assignRole(await Role.ensureAdmin())
    const owner = await UserFactory.merge({
      fullName: 'Ana Martínez',
      email: 'ana@example.org',
    }).create()
    await grantProAnnual(owner)
    await createDraftZineForUser(owner, 'Riso Club')
    await seedAssetsSummingToBytes(owner, 13 * 1024 * 1024)
    await setupPublishedZine({ title: 'Other author' })
    await browserContext.loginAs(admin)
    const page = await visit(route('home'))
    await page.getByRole('button', { name: 'Cuenta', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Moderación', exact: true }).click()
    await page.assertPath(route('admin_zine_publications.index'))
    await page.getByRole('link', { name: 'Usuarios', exact: true }).click()
    await page.assertVisible(page.getByText('Admin Example', { exact: true }))
    await page.getByRole('searchbox').fill('ana@')
    await page.getByRole('button', { name: 'Buscar', exact: true }).click()
    await page.assertNotExists(page.getByText('Admin Example', { exact: true }))
    const row = page.getByRole('row').filter({ hasText: 'Ana Martínez' })
    await page.assertVisible(row.getByRole('cell', { name: 'Pro', exact: true }))
    await page.assertVisible(row.getByText('1', { exact: true }))
    await page.assertTextContains(
      row.getByRole('meter', { name: 'Espacio para imágenes', exact: true }),
      '13MB / 1GB'
    )
    await row.getByRole('link', { name: 'Ver fanzines de ana@example.org', exact: true }).click()
    await page.assertVisible(page.getByText('Riso Club', { exact: true }))
    await page.assertNotExists(page.getByText('Other author', { exact: true }))
  })

  test('the directory counts migrated and independent copies alongside pending uploads', async ({
    visit,
    route,
    browserContext,
  }) => {
    useFakeDisk()
    const admin = await UserFactory.create()
    await admin.assignRole(await Role.ensureAdmin())
    const owner = await library()
    await setupLegacyImage(owner)
    await setupLegacyImage(owner)
    await owner.createImageDraft()
    await owner.upload()
    const migration = await ace.create(MigrateZineImages, ['--apply'])
    await migration.exec()
    migration.assertSucceeded()
    await browserContext.loginAs(admin)
    const page = await visit(route('admin_users.index'))
    const row = page.getByRole('row').filter({ hasText: owner.user.email })
    await page.assertTextContains(
      row.getByRole('meter', { name: 'Espacio para imágenes', exact: true }),
      `${4 * TINY_PNG_BYTES.length}B / 50MB`
    )
  })

  test('shows each account’s current limits and excludes released images from storage', async ({
    visit,
    route,
    browserContext,
  }) => {
    const admin = await UserFactory.create()
    await admin.assignRole(await Role.ensureAdmin())
    const owner = await UserFactory.create()
    await grantLapsedProAnnual(owner)
    await seedDraftZinesForUser(owner, 12)
    await seedAssetsSummingToBytes(owner, 55 * 1024 * 1024)
    const released = await owner.related('zineAssets').query().orderBy('id').firstOrFail()
    await released.merge({ releasedAt: DateTime.now() }).save()

    await browserContext.loginAs(admin)
    const page = await visit(route('admin_users.index'))
    await page.setViewportSize({ width: 375, height: 812 })
    const empty = page.getByRole('row').filter({ hasText: admin.email })
    await page.assertVisible(empty.getByText('0', { exact: true }))
    await page.assertTextContains(
      empty.getByRole('meter', { name: 'Espacio para imágenes', exact: true }),
      '0B / 50MB'
    )

    const row = page.getByRole('row').filter({ hasText: owner.email })
    const storage = row.getByRole('meter', { name: 'Espacio para imágenes', exact: true })
    await page.assertVisible(row.getByText('12', { exact: true }))
    await page.assertTextContains(storage, '45MB / 50MB')
    await page.assertTextContains(storage, 'Casi al límite')
  })

  test('counts distinct images across saved and retained versions, excluding pending uploads', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const { owner, id, shared, publication } = await setupPreviousPublication()
    const pending = await owner.upload('jpeg', string.uuid(), id)
    assert.equal(pending.status, 200)
    const admin = await UserFactory.create()
    await admin.assignRole(await Role.ensureAdmin())
    await browserContext.loginAs(admin)
    const page = await visit(route('admin_zines.index'))
    await page.assertVisible(page.getByRole('columnheader', { name: 'Imágenes', exact: true }))
    const row = page.getByRole('row').filter({ hasText: owner.user.email })
    await page.assertVisible(row.getByText('2 (2MB)', { exact: true }))

    assert.equal(await status(owner.removePrevious(id, publication.revision)), 200)
    await page.reload()
    await page.assertVisible(row.getByText(`1 (${shared.bytes.formatted})`, { exact: true }))
  })

  test('measures a legacy fanzine with repeated placements and unused image metadata', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    useFakeDisk()
    const owner = await library()
    const { id, bytes } = await setupLegacyImage(owner)
    const other = await setupLegacyImage(owner, { photo: createSolidPngBytes(1, 2, 3) })
    const draft = await owner.user.related('zines').query().where('id', id).firstOrFail()
    // flow-allow flow-design-tests: only older saves could retain unplaced image metadata.
    const document = structuredClone(draft.document)
    document.pages[1].elements.push({ ...document.pages[0].elements[1], id: 'repeat' })
    Object.assign(document.assets, createSampleZineDocument({ assetSha256: other.hash }).assets)
    await draft.merge({ document, title: 'Collage' }).save()
    assert.equal(await status(owner.publish(id, publicationForm('Collage'))), 200)

    const admin = await UserFactory.create()
    await admin.assignRole(await Role.ensureAdmin())
    await browserContext.loginAs(admin)
    const page = await visit(route('admin_zines.index'))
    const row = page.getByRole('row').filter({ hasText: 'Collage' })
    const total =
      2 * Buffer.byteLength(JSON.stringify(document)) + bytes + 2 * TINY_PNG_BYTES.length
    await page.assertVisible(row.getByText(`1 (${bytes}B)`, { exact: true }))
    await page.assertVisible(row.getByText(string.bytes.format(total)!, { exact: true }))
  })

  test('counts a switched image retained only in a published {$self} fill')
    .with(['rect', 'circle'] as const)
    .run(async ({ visit, route, browserContext, assert }, type) => {
      useFakeDisk()
      const owner = await library()
      const { id, hash, bytes } = await setupSwitchedImage(owner)
      const draft = await owner.user.related('zines').query().where('id', id).firstOrFail()
      // flow-allow flow-design-tests: recreate an image fill saved before independent charging.
      const document = structuredClone(draft.document)
      document.pages[0].elements = [
        {
          type,
          id: 'shape',
          x: 10,
          y: 10,
          width: 100,
          height: 100,
          rotation: 0,
          opacity: 1,
          stroke: '#000000',
          strokeWidth: 0,
          fill: '#ffffff',
          fillImage: { src: 'asset://' + hash, naturalWidth: 1, naturalHeight: 1 },
        },
      ]
      await draft.merge({ document, elementCount: 1 }).save()
      assert.equal(await status(owner.publish(id, publicationForm('Shapes'))), 200)
      assert.equal(await status(owner.save(undefined, id)), 200)

      const admin = await UserFactory.create()
      await admin.assignRole(await Role.ensureAdmin())
      await browserContext.loginAs(admin)
      const page = await visit(route('admin_zines.index'))
      const row = page.getByRole('row').filter({ hasText: owner.user.email })
      await page.assertVisible(row.getByText(`1 (${bytes}B)`, { exact: true }))
    })

  test('marks the total as a minimum when an older preview has no recorded size', async ({
    visit,
    route,
    browserContext,
  }) => {
    const { author, zine, publication } = await setupPublishedZine({
      coverText: 'Été 🌿'.repeat(12),
    })
    // flow-allow flow-design-tests: older covers predate recorded preview sizes.
    await zine.merge({ coverKey: 'old-cover.png' }).save()
    const admin = await UserFactory.create()
    await admin.assignRole(await Role.ensureAdmin())
    await browserContext.loginAs(admin)
    const page = await visit(route('admin_zines.index', [], { qs: { userId: author.id } }))
    await page.setViewportSize({ width: 375, height: 812 })
    const row = page.getByRole('row').filter({ hasText: zine.title })
    const bytes =
      Buffer.byteLength(JSON.stringify(zine.document)) +
      Buffer.byteLength(JSON.stringify(publication.document))
    await page.assertVisible(row.getByText('0 (0B)', { exact: true }))
    await page.assertVisible(
      row.getByText(`Al menos ${string.bytes.format(bytes)}`, { exact: true })
    )
  })

  test('filters saved versions independently of their public snapshots', async ({
    visit,
    route,
    browserContext,
  }) => {
    const admin = await UserFactory.create()
    await admin.assignRole(await Role.ensureAdmin())
    const removed = await setupPublishedZine({ title: 'Jardín' })
    await removed.publication.merge({ status: ZinePublicationStatus.TAKEN_DOWN }).save()
    const hidden = await setupPublishedZine({ title: '100% Punk' })
    await hidden.publication.merge({ status: ZinePublicationStatus.UNPUBLISHED }).save()
    const control = await setupPublishedZine({ title: '1000 Posters' })
    await control.publication.merge({ status: ZinePublicationStatus.UNPUBLISHED }).save()
    const shared = await setupPublishedZine({ title: '1000 Nights' })
    await shared.zine.merge({ version: 2 }).save()
    await createDraftZineForUser(hidden.author, 'Riso Club')
    await browserContext.loginAs(admin)
    const page = await visit(route('admin_zines.index'))
    await page.assertVisible(
      page
        .getByRole('row')
        .filter({ hasText: 'Riso Club' })
        .getByText('Borrador privado', { exact: true })
    )
    await page.assertVisible(page.getByText('Cambios sin publicar', { exact: true }))
    await page.assertVisible(
      page.getByRole('row').filter({ hasText: 'Jardín' }).getByText('Retirado', { exact: true })
    )
    await page.getByRole('combobox', { name: 'Estado', exact: true }).selectOption('unpublished')
    await page.getByRole('searchbox').fill('100%')
    await page.getByRole('button', { name: 'Buscar', exact: true }).click()
    await page.assertNotExists(page.getByText('Riso Club', { exact: true }))
    await page.assertVisible(page.getByText('100% Punk', { exact: true }))
    await page.assertNotExists(page.getByText('1000 Posters', { exact: true }))
    await page.assertNotExists(page.getByText('1000 Nights', { exact: true }))
    await page.getByRole('combobox', { name: 'Estado', exact: true }).selectOption('draft')
    await page.getByRole('button', { name: 'Buscar', exact: true }).click()
    await page.assertVisible(page.getByText('No se encontraron fanzines.', { exact: true }))
    await page.getByRole('link', { name: 'Limpiar', exact: true }).click()
    await page.assertVisible(page.getByText('Riso Club', { exact: true }))
    await page.assertVisible(page.getByText('100% Punk', { exact: true }))
  })

  test('filters by status and matches the owner email independently of the title', async ({
    visit,
    route,
    browserContext,
  }) => {
    const admin = await UserFactory.create()
    await admin.assignRole(await Role.ensureAdmin())
    const active = await setupPublishedZine({ title: 'Summer' })
    const removed = await setupPublishedZine({ title: 'Winter' })
    await removed.publication.merge({ status: ZinePublicationStatus.TAKEN_DOWN }).save()
    await browserContext.loginAs(admin)
    const page = await visit(route('admin_zines.index'))
    await page.getByRole('combobox', { name: 'Estado', exact: true }).selectOption('active')
    await page.getByRole('button', { name: 'Buscar', exact: true }).click()
    await page.assertVisible(page.getByRole('link', { name: 'Limpiar', exact: true }))
    await page.assertVisible(page.getByText(active.zine.title, { exact: true }))
    await page.assertNotExists(page.getByText(removed.zine.title, { exact: true }))
    await page.getByRole('combobox', { name: 'Estado', exact: true }).selectOption('all')
    await page.getByRole('searchbox').fill(removed.author.email)
    await page.getByRole('button', { name: 'Buscar', exact: true }).click()
    await page.assertVisible(page.getByText(removed.zine.title, { exact: true }))
    await page.assertNotExists(page.getByText(active.zine.title, { exact: true }))
  })

  test('opens the latest saved document and private image for a {state} fanzine')
    .with([
      { state: 'never-published', published: false },
      { state: 'previously published', published: true },
    ])
    .run(async ({ visit, route, browserContext, assert }, { published }) => {
      using disk = drive.fake('fs')
      const admin = await UserFactory.create()
      const role = await Role.create({
        name: 'reader',
        permissions: [permissions.getKey('admin.access')],
      })
      await admin.assignRole(role)
      const shared = published ? await setupPublishedZine({ title: 'Original snapshot' }) : null
      const author = shared?.author ?? (await UserFactory.create())
      const sha256 = 'a'.repeat(64)
      const asset = await ZineAsset.create({
        userId: author.id,
        sha256,
        storageKey: 'drafts/cover.png',
        mimeType: 'image/png',
        bytes: TINY_PNG_BYTES.length,
        naturalWidth: 1,
        naturalHeight: 1,
      })
      await disk.put(asset.storageKey!, TINY_PNG_BYTES)
      const title = 'Night garden'
      const document = createSampleZineDocument({ assetSha256: sha256, title, coverText: title })
      const zine = shared
        ? await shared.zine.merge({ title, document, version: 2 }).save()
        : await Zine.create({ userId: author.id, title, document })
      await browserContext.loginAs(admin)
      const page = await visit(route('home'))
      await page.setViewportSize({ width: 375, height: 812 })
      await page.getByRole('button', { name: 'Menú', exact: true }).click()
      await page.assertNotExists(page.getByRole('menuitem', { name: 'Moderación', exact: true }))
      await page.getByRole('menuitem', { name: 'Admin', exact: true }).click()
      await page.assertPath(route('admin.index'))
      await page
        .getByRole('navigation', { name: 'Administración', exact: true })
        .getByRole('link', { name: 'Fanzines', exact: true })
        .click()
      await page.assertPath(route('admin_zines.index'))
      await page.assertVisible(page.getByText(`1 (${TINY_PNG_BYTES.length}B)`, { exact: true }))
      const imageUrl = route('admin_zine_assets.show', { zine_id: zine.id, sha256 })
      const image = page.waitForResponse(
        (response) => new URL(response.url()).pathname === new URL(imageUrl, page.url()).pathname
      )
      await page.getByRole('link', { name: 'Ver Night garden', exact: true }).click()
      await page.assertVisible(page.getByRole('heading', { name: title, exact: true }))
      await page.assertVisible(page.getByTestId('reader-page-front-cover'))
      const response = await image
      assert.equal(response.status(), 200)
      assert.include(response.headers()['cache-control'], 'no-store')
      await page.getByRole('button', { name: 'Página siguiente', exact: true }).click()
      await page.assertVisible(page.getByTestId('reader-page-p1'))
      await page.goBack()
      await page.assertVisible(page.getByText('Night garden', { exact: true }))
      const editor = await browserContext.request.get(route('zines.edit', { id: zine.id }))
      assert.equal(editor.status(), 404)
    })

  test('keeps owner, title and status filters when paging through drafts', async ({
    visit,
    route,
    browserContext,
  }) => {
    const admin = await UserFactory.create()
    await admin.assignRole(await Role.ensureAdmin())
    const { author } = await setupPublishedZine({ title: 'Weekly news' })
    await seedDraftZinesForUser(author, 21, 'Weekly')
    await browserContext.loginAs(admin)
    const page = await visit(route('admin_users.index'))
    await page.getByRole('link', { name: `Ver fanzines de ${author.email}`, exact: true }).click()
    await page
      .getByRole('searchbox', { name: 'Título o correo que empiece por…', exact: true })
      .fill('Weekly')
    await page.getByRole('combobox', { name: 'Estado', exact: true }).selectOption('draft')
    await page.getByRole('button', { name: 'Buscar', exact: true }).click()
    await page.assertVisible(page.getByRole('link', { name: 'Limpiar', exact: true }))
    await page.getByRole('link', { name: 'Siguiente', exact: true }).click()
    await page.assertVisible(page.getByText('Weekly #1', { exact: true }))
    await page.assertNotExists(page.getByText('Weekly news', { exact: true }))
    await page.assertQueryString({
      userId: String(author.id),
      q: 'Weekly',
      status: 'draft',
      page: '2',
    })
  })

  test('keeps the user search when paging through matching accounts', async ({
    visit,
    route,
    browserContext,
  }) => {
    const admin = await UserFactory.merge({
      fullName: 'Admin',
      email: 'admin@example.org',
    }).create()
    await admin.assignRole(await Role.ensureAdmin())
    await UserFactory.merge(
      Array.from({ length: 21 }, (_, i) => ({
        fullName: `Weekly ${i}`,
        email: `weekly${i}@example.org`,
      }))
    ).createMany(21)
    await browserContext.loginAs(admin)
    const page = await visit(route('admin_users.index'))
    await page.getByRole('searchbox').fill('Weekly')
    await page.getByRole('button', { name: 'Buscar', exact: true }).click()
    await page.assertVisible(page.getByRole('link', { name: 'Limpiar', exact: true }))
    await page.assertVisible(page.getByText('Weekly 20', { exact: true }))
    await page.assertNotExists(page.getByText('Weekly 0', { exact: true }))
    await page.getByRole('link', { name: 'Siguiente', exact: true }).click()
    await page.assertVisible(page.getByText('Weekly 0', { exact: true }))
    await page.assertNotExists(page.getByRole('table').getByText('Admin', { exact: true }))
    await page.assertQueryString({ q: 'Weekly', page: '2' })
  })

  test('recovers a stale directory page without losing the search', async ({
    visit,
    route,
    browserContext,
  }) => {
    const admin = await UserFactory.merge({ fullName: 'Directory Reader' }).create()
    await admin.assignRole(await Role.ensureAdmin())
    await browserContext.loginAs(admin)
    const page = await visit(route('admin_users.index', [], { qs: { q: 'Directory', page: 2 } }))
    await page.assertVisible(
      page.getByRole('status').filter({ hasText: 'Esta página ya no está disponible.' })
    )
    await page.getByRole('link', { name: 'Ir a la última página', exact: true }).click()
    await page.assertVisible(page.getByText('Directory Reader', { exact: true }))
    await page.assertQueryString({ q: 'Directory', page: '1' })
  })

  test('keeps directory searches out of the referrer when opening a result in a new tab', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const admin = await UserFactory.create()
    await admin.assignRole(await Role.ensureAdmin())
    await browserContext.loginAs(admin)
    const page = await visit(route('admin_users.index'))
    await page.getByRole('searchbox').fill(admin.email)
    await page.getByRole('button', { name: 'Buscar', exact: true }).click()
    await page.assertVisible(page.getByRole('link', { name: 'Limpiar', exact: true }))
    const [result] = await Promise.all([
      browserContext.waitForEvent('page', { timeout: 10000 }),
      page
        .getByRole('link', { name: `Ver fanzines de ${admin.email}`, exact: true })
        .click({ modifiers: ['ControlOrMeta'] }),
    ])
    await result.waitForURL((url) => url.pathname === route('admin_zines.index'))
    assert.notInclude(await result.evaluate<string>('document.referrer'), 'q=')
    await result.close()
  })

  test('denies update, delete, and moderate actions to a directory reader', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const reader = await UserFactory.create()
    const role = await Role.create({
      name: 'reader',
      permissions: [permissions.getKey('admin.access')],
    })
    await reader.assignRole(role)
    const { zine, publication } = await setupPublishedZine()
    await browserContext.loginAs(reader)
    const page = await visit(route('admin_users.index'))
    await page.assertVisible(page.getByRole('heading', { name: 'Usuarios', exact: false }))
    await page.assertNotExists(page.getByRole('link', { name: 'Moderación', exact: true }))
    const headers = await getXsrfHeader(browserContext)

    const moderate = await browserContext.request.post(
      urlFor.post('zine_moderations.store', { id: publication.id }).url,
      { headers, data: { action: 'take_down' } }
    )
    assert.equal(moderate.status(), 403)

    const update = await browserContext.request.patch(
      urlFor.patch('zines.update', { id: zine.id }).url,
      {
        headers,
        data: { title: 'Changed title', expectedVersion: zine.version },
      }
    )
    assert.equal(update.status(), 404)

    const destroy = await browserContext.request.delete(
      urlFor.delete('zines.destroy', { id: zine.id }).url,
      { headers }
    )
    assert.equal(destroy.status(), 404)
  })

  test('does not expose a different draft’s image by hash', async ({
    route,
    browserContext,
    assert,
  }) => {
    const admin = await UserFactory.create()
    await admin.assignRole(await Role.ensureAdmin())
    const { author, zine } = await setupPublishedZine()
    const sha256 = 'c'.repeat(64)
    await ZineAsset.create({
      userId: author.id,
      sha256,
      storageKey: 'other.png',
      mimeType: 'image/png',
      bytes: TINY_PNG_BYTES.length,
      naturalWidth: 1,
      naturalHeight: 1,
    })
    await browserContext.loginAs(admin)
    const response = await browserContext.request.get(
      route('admin_zine_assets.show', { zine_id: zine.id, sha256 })
    )
    assert.equal(response.status(), 404)
  })

  test('denies {$self} without admin access')
    .with([
      'admin.index',
      'admin_users.index',
      'admin_zines.index',
      'admin_zines.show',
      'admin_zine_assets.show',
    ] as const)
    .run(async ({ route, browserContext, assert }, name) => {
      const moderator = await UserFactory.create()
      const role = await Role.create({
        name: 'moderator',
        permissions: [permissions.getKey('admin.moderateZines')],
      })
      await moderator.assignRole(role)
      await browserContext.loginAs(moderator)
      const target =
        name === 'admin_zine_assets.show'
          ? route(name, { zine_id: 1, sha256: 'a'.repeat(64) })
          : name === 'admin_zines.show'
            ? route(name, { id: 1 })
            : route(name)
      const response = await browserContext.request.get(target)
      assert.equal(response.status(), 403)
    })
})
