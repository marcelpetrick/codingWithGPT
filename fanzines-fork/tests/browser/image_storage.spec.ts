import { visitMigratedLibrary } from '#tests/helpers/image_migration'
import { library as signInLibrary } from '#tests/helpers/image_quota'
import { setupLegacyImage } from '#tests/helpers/r2_images'
import { test } from '@japa/runner'
import { urlFor } from '@adonisjs/core/services/url_builder'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import drive from '@adonisjs/drive/services/main'
import limiter from '@adonisjs/limiter/services/main'
import { useFakeDisk } from '#tests/helpers/drive'
import { UserFactory } from '#database/factories/user_factory'
import { seedAssetsSummingToBytes } from '#tests/helpers/entitlement_fixtures'
import {
  createDraftZineForUser,
  createSampleZineDocument,
  sizedPng,
} from '#tests/helpers/zine_fixtures'
import { FREE_MAX_ASSET_BYTES_PER_USER } from '#values/zine_limits'

test.group('Manage image storage', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(({ context }) =>
    context.browserContext.initiateSession({ domain: process.env.HOST })
  )
  group.each.teardown(() => limiter.clear(['memory']))

  test('replaces a private shape image with a smaller one {usage} capacity')
    .with([
      { usage: 'at', reserved: 48, expected: '49MB / 50MB' },
      { usage: 'above', reserved: 51, expected: '52MB / 50MB' },
    ])
    .run(async ({ browserContext, visit, route }, { reserved, expected }) => {
      useFakeDisk()
      const user = await UserFactory.create()
      const draft = await createDraftZineForUser(user, 'Shapes')
      await browserContext.loginAs(user)
      const page = await visit(route('localized.zines.edit', { locale: 'en', id: draft.id }))
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.getByRole('button', { name: 'Shape', exact: true }).click()
      await page.getByRole('menuitem', { name: 'Rectangle', exact: true }).click()
      const [fill] = await Promise.all([
        page.waitForEvent('filechooser'),
        page.getByRole('button', { name: 'Fill with image', exact: true }).click(),
      ])
      await fill.setFiles({ name: 'large.png', mimeType: 'image/png', buffer: sizedPng(2) })
      await page.assertVisible(page.getByText('large.png', { exact: true }))
      await page.keyboard.press('Control+s')
      const status = page.getByTestId('cloud-save-status')
      await page.assertText(status, 'Saved')

      await seedAssetsSummingToBytes(user, reserved * 1024 * 1024)
      const [replace] = await Promise.all([
        page.waitForEvent('filechooser'),
        page.getByRole('button', { name: 'Replace image', exact: true }).click(),
      ])
      await replace.setFiles({ name: 'small.png', mimeType: 'image/png', buffer: sizedPng(1) })
      await page.assertVisible(page.getByText('small.png', { exact: true }))
      await page.keyboard.press('Control+s')
      await page.assertText(status, 'Saved')
      const shelf = await visit(route('localized.zines.index', { locale: 'en' }))
      await shelf.assertTextContains(shelf.getByRole('meter'), expected)
    })

  test('three placements add 2 MB per fanzine and deleting one leaves the second readable', async ({
    browserContext,
    visit,
    route,
    assert,
  }) => {
    useFakeDisk()
    const user = await UserFactory.create()
    const first = await createDraftZineForUser(user, 'First edition')
    const second = await createDraftZineForUser(user, 'Second edition')
    await browserContext.loginAs(user)
    const photo = sizedPng(2)
    for (const draft of [first, second]) {
      const editor = await visit(route('localized.zines.edit', { locale: 'en', id: draft.id }))
      await editor.setViewportSize({ width: 1280, height: 800 })
      const [picker] = await Promise.all([
        editor.waitForEvent('filechooser'),
        editor.getByRole('button', { name: 'Image', exact: true }).click(),
      ])
      await picker.setFiles(
        ['a', 'b', 'c'].map((name) => ({
          name: name + '.png',
          mimeType: 'image/png',
          buffer: photo,
        }))
      )
      await editor.assertVisible(editor.getByText('3 of 8 pages', { exact: true }))
      await editor.getByTestId('editor-title-input').press('Control+s')
      await editor.assertText(editor.getByTestId('cloud-save-status'), 'Saved')
      await editor.close()
    }

    const library = await visit(route('localized.zines.index', { locale: 'en' }))
    await library.setViewportSize({ width: 1280, height: 800 })
    const meter = library.getByRole('meter', { name: 'Image storage', exact: true })
    await library.assertTextContains(meter, '4MB / 50MB')
    const card = library.getByRole('article').filter({ hasText: first.title })
    await library.assertTextContains(card, 'Images · 2MB')
    await card.getByRole('button', { name: 'More options', exact: true, expanded: false }).click()
    await library.getByRole('menuitem', { name: 'Delete', exact: true }).click()
    await library.getByRole('button', { name: 'Delete fanzine', exact: true }).click()
    await library.assertTextContains(meter, '2MB / 50MB')
    const loaded = library.waitForResponse((response) =>
      response.url().includes(`/zines/${second.id}/assets/`)
    )
    await library
      .getByRole('heading', { name: second.title, exact: true })
      .getByRole('link')
      .click()
    const response = await loaded
    assert.deepEqual(await response.body(), photo)
    await library.assertVisible(library.getByText('3 of 8 pages', { exact: true }))
  })

  test('frees space in the library and retries in the original editor', async ({
    browserContext,
    visit,
    route,
    assert,
  }) => {
    using disk = drive.fake('fs')
    const user = await UserFactory.create()
    await seedAssetsSummingToBytes(user, FREE_MAX_ASSET_BYTES_PER_USER)
    const image = await user.related('zineAssets').query().firstOrFail()
    const old = await createDraftZineForUser(user, 'Old edition')
    old.document = createSampleZineDocument({ title: old.title, assetSha256: image.sha256 })
    await old.save()
    await drive.use().put(image.storageKey!, 'retained until cleanup')
    const draft = await createDraftZineForUser(user, 'Work in progress')
    await browserContext.loginAs(user)
    const page = await visit(route('localized.zines.edit', { locale: 'en', id: draft.id }))
    await page.setViewportSize({ width: 1280, height: 800 })
    const [picker] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: 'Image', exact: true }).click(),
    ])
    await picker.setFiles(app.makePath('tests/fixtures/blue-600x300.png'))
    const status = page.getByTestId('cloud-save-status')
    await page.assertTextContains(status, 'Image storage full')
    const [library] = await Promise.all([
      page.waitForEvent('popup'),
      page.getByRole('link', { name: 'Manage storage', exact: true }).click(),
    ])
    await library.setViewportSize({ width: 1280, height: 800 })
    const card = library.getByRole('article').filter({ hasText: old.title })
    await card.getByText('Images · 10MB', { exact: true }).waitFor()
    await card.getByRole('button', { name: 'More options', exact: true, expanded: false }).click()
    await library.getByRole('menuitem', { name: 'Delete', exact: true }).click()
    await library.getByRole('dialog').getByText('Deleting frees 10MB', { exact: true }).waitFor()
    await library.getByRole('button', { name: 'Delete fanzine', exact: true }).click()
    await library
      .getByRole('meter', { name: 'Image storage', exact: true })
      .getByText('40MB / 50MB', { exact: true })
      .waitFor()
    await library.close()
    disk.assertExists(image.storageKey!)
    const upload = page.waitForResponse(
      (response) => new URL(response.url()).pathname === urlFor.post('zine_assets.store').url
    )
    await page.getByRole('button', { name: 'Retry cloud save', exact: true }).click()
    await page.assertText(status, 'Saved')
    const uploaded = await upload
    const { data } = (await uploaded.json()) as {
      data: { sha256: string; bytes: { raw: number } }
    }
    const path = route('zine_draft_assets.show', { zine_id: draft.id, sha256: data.sha256 })
    const reloaded = page.waitForResponse((response) => new URL(response.url()).pathname === path)
    await page.reload()
    const persisted = await reloaded
    assert.equal(persisted.status(), 200)
    assert.lengthOf(await persisted.body(), data.bytes.raw)
    await page.assertText(status, 'Saved')
  })

  test('the account meter includes images from both library pages', async (ctx) => {
    const page = await visitMigratedLibrary(ctx)
    const meter = page.getByRole('meter', { name: 'Image storage', exact: true })
    await page.assertTextContains(meter, '5MB / 1GB')
    await page.getByRole('link', { name: 'Next', exact: true }).click()
    await page.assertVisible(page.getByText('Page 2 of 2', { exact: true }))
    await page.assertTextContains(meter, '5MB / 1GB')
  })

  test('the library shows {item} separately on each page')
    .with([
      { item: 'pending uploads', text: 'Includes 1MB of pending uploads.', exact: false },
      { item: 'each migrated copy’s image usage', text: 'Images · 2MB', exact: true },
    ])
    .run(async (ctx, { text, exact }) => {
      const page = await visitMigratedLibrary(ctx)
      const value = page.getByText(text, { exact })
      await page.assertVisible(value)
      await page.getByRole('link', { name: 'Next', exact: true }).click()
      await page.assertVisible(page.getByText('Page 2 of 2', { exact: true }))
      await page.assertVisible(value)
    })

  test('the storage explanation illustrates how migration can increase usage', async (ctx) => {
    const page = await visitMigratedLibrary(ctx)
    await page.getByText('How image storage is counted', { exact: true }).click()
    await page.assertVisible(page.getByText('from 2 MB to 60 MB', { exact: false }))
  })

  test('the deletion estimate on page two counts only the selected migrated copy', async (ctx) => {
    const page = await visitMigratedLibrary(ctx)
    await page.getByRole('link', { name: 'Next', exact: true }).click()
    await page.assertVisible(page.getByText('Page 2 of 2', { exact: true }))
    await page.getByRole('button', { name: 'More options', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Delete', exact: true }).click()
    await page.assertTextContains(page.getByRole('dialog'), 'Deleting frees 2MB')
  })

  test('a library waiting for migration shows how much deletion actually frees', async ({
    browserContext,
    visit,
    route,
  }) => {
    useFakeDisk()
    const owner = await signInLibrary()
    const photo = sizedPng(2)
    const { id } = await setupLegacyImage(owner, { photo })
    await setupLegacyImage(owner, { photo })
    await browserContext.loginAs(owner.user)
    const page = await visit(route('localized.zines.index', { locale: 'en' }))
    const meter = page.getByRole('meter', { name: 'Image storage', exact: true })
    await page.assertTextContains(meter, '2MB / 50MB')
    await page.assertVisible(
      page.getByText('Some images still count only once across your library.', { exact: false })
    )
    await page.getByTestId(`zine-menu-${id}`).click()
    await page.getByRole('menuitem', { name: 'Delete', exact: true }).click()
    await page.assertTextContains(page.getByRole('dialog'), 'Deleting frees 0B')
    await page.getByRole('button', { name: 'Delete fanzine', exact: true }).click()
    await page.assertElementsCount(page.getByRole('article'), 1)
    await page.assertTextContains(meter, '2MB / 50MB')
  })
})
