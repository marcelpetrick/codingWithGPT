import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { urlFor } from '@adonisjs/core/services/url_builder'
import limiter from '@adonisjs/limiter/services/main'
import { UserFactory } from '#database/factories/user_factory'
import {
  formerFanzineLimits,
  grantCanceledAnnualInGracePeriod,
  grantManualCompPro,
  seedAssetsSummingToBytes,
  seedDraftZinesForUser,
} from '#tests/helpers/entitlement_fixtures'
import { createDraftZineForUser, sizedPng } from '#tests/helpers/zine_fixtures'
import { copyId, library, status } from '#tests/helpers/image_quota'
import { useFakeDisk } from '#tests/helpers/drive'

test.group('My fanzines dashboard', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => () => limiter.clear(['memory']))
  // WebKit rejects the default Japa cookie domain when it includes the test server port.
  group.each.setup(({ context }) =>
    context.browserContext.initiateSession({ domain: process.env.HOST })
  )

  test('warns only about image storage on a populated Free dashboard', async ({
    assert,
    browserContext,
    visit,
    route,
  }) => {
    const user = await UserFactory.create()
    await seedDraftZinesForUser(user, 12)
    await seedAssetsSummingToBytes(user, 50 * 1024 * 1024)
    await browserContext.loginAs(user)
    const page = await visit(route('localized.zines.index', { locale: 'en' }))
    await page.setViewportSize({ width: 320, height: 640 })
    await page.assertVisible(page.getByText('Fanzines (12)', { exact: true }))
    const meter = page.getByRole('meter')
    await page.assertTextContains(meter, 'Image storage')
    await page.assertTextContains(meter, 'Limit reached')
    assert.equal(await meter.getAttribute('aria-valuenow'), '100')
    assert.equal(await meter.getAttribute('aria-valuetext'), '50MB / 50MB')
  })

  test('hides the upgrade link until the pending checkout notice is dismissed', async ({
    browserContext,
    visit,
    route,
  }) => {
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(`${route('localized.zines.index', { locale: 'en' })}?checkout=success`)
    await page.setViewportSize({ width: 390, height: 844 })
    const banner = page.getByTestId('checkout-return-banner')
    await page.assertVisible(banner.getByRole('button', { name: 'Refresh status', exact: true }))
    const upgrade = page.getByRole('link', { name: 'Upgrade to Pro', exact: true })
    await page.assertNotExists(upgrade)
    await banner.getByRole('button', { name: 'Close', exact: true }).click()
    await page.assertVisible(upgrade)
    await upgrade.click()
    await page.assertPath(route('localized.pro_pages.show', { locale: 'en' }))
  })

  test('retains the cancellation date and billing options during annual access', async ({
    browserContext,
    visit,
    route,
  }) => {
    const user = await UserFactory.create()
    await grantCanceledAnnualInGracePeriod(user, {
      currentPeriodEnd: DateTime.local(2099, 6, 15, 12),
    })
    await browserContext.loginAs(user)
    const page = await visit(route('localized.zines.index', { locale: 'en' }))
    const account = page.getByRole('complementary', { name: 'Plan and billing', exact: true })
    await page.assertVisible(account.getByText('Cancels on Jun 15, 2099', { exact: true }))
    await page.assertVisible(account.getByRole('button', { name: 'Manage billing', exact: true }))
    await page.assertVisible(account.getByRole('link', { name: 'Switch to Lifetime', exact: true }))
  })

  test('shows the formatted total across library pages without a count warning', async ({
    browserContext,
    visit,
    route,
  }) => {
    const user = await UserFactory.create()
    await grantManualCompPro(user)
    await seedDraftZinesForUser(user, 500, 'Winter')
    await seedDraftZinesForUser(user, 500, 'Summer')
    await browserContext.loginAs(user)
    const page = await visit(route('localized.zines.index', { locale: 'en' }))
    await page.assertVisible(page.getByText('Fanzines (1,000)', { exact: true }))
    await page.assertTextContains(page.getByRole('meter'), '0B / 1GB')
    await page.assertNotExists(page.getByText('Limit reached', { exact: true }))
  })

  test('omits the billing portal for complimentary Pro', async ({
    browserContext,
    visit,
    route,
  }) => {
    const user = await UserFactory.create()
    await grantManualCompPro(user)
    await browserContext.loginAs(user)
    const page = await visit(route('localized.zines.index', { locale: 'en' }))
    const account = page.getByRole('complementary', { name: 'Plan and billing', exact: true })
    await page.assertVisible(account.getByText('Pro Lifetime', { exact: true }))
    await page.assertNotExists(account.getByRole('button', { name: 'Manage billing', exact: true }))
  })

  test('flashes an English confirmation when renaming a zine from the English dashboard', async ({
    browserContext,
    visit,
    route,
  }) => {
    const user = await UserFactory.create()
    const zine = await createDraftZineForUser(user, 'Issue Zero')
    await browserContext.loginAs(user)

    const page = await visit(route('localized.zines.index', { locale: 'en' }))
    await page.getByTestId(`zine-menu-${zine.id}`).click()
    await page.getByRole('menuitem', { name: 'Rename', exact: true }).click()
    await page.getByLabel('Fanzine title', { exact: true }).fill('Issue One')
    await page.getByRole('button', { name: 'Save name', exact: true }).click()

    await page.assertVisible(page.getByRole('heading', { name: 'Issue One', exact: true }))
    await page.assertVisible(page.getByText('Fanzine renamed', { exact: true }))
    await page.assertNotExists(page.getByText('Fanzine renombrado', { exact: true }))
  })

  test('preserves the zine document locale when renaming from a different UI locale', async ({
    browserContext,
    visit,
    route,
    db,
  }) => {
    const user = await UserFactory.create()
    const zine = await createDraftZineForUser(user, 'Edición uno', { locale: 'es' })
    await browserContext.loginAs(user)

    const page = await visit(route('localized.zines.index', { locale: 'en' }))
    await page.getByTestId(`zine-menu-${zine.id}`).click()
    await page.getByRole('menuitem', { name: 'Rename', exact: true }).click()
    await page.getByLabel('Fanzine title', { exact: true }).fill('Edición dos')
    await page.getByRole('button', { name: 'Save name', exact: true }).click()

    await page.assertVisible(page.getByRole('heading', { name: 'Edición dos', exact: true }))
    await db.assertHas('zines', { id: zine.id, title: 'Edición dos', locale: 'es' })
  })

  test('retrying a lost Duplicate response keeps one readable 2 MB copy after deleting the original', async ({
    assert,
    browserContext,
    route,
    visit,
  }) => {
    useFakeDisk()
    const owner = await library()
    const photo = sizedPng(2)
    const { id, hash } = await owner.createImageDraft(photo)
    await browserContext.loginAs(owner.user)
    const page = await visit(route('localized.zines.index', { locale: 'en' }))
    await page.setViewportSize({ width: 390, height: 844 })
    const meter = page.getByRole('meter', { name: 'Image storage', exact: true })
    await page.assertTextContains(meter, '2MB / 50MB')
    await page.route(
      urlFor.post('zine_duplicates.store', { id }).url,
      async (request) => {
        const response = await request.fetch({ maxRedirects: 0 })
        assert.equal(response.status(), 302)
        await request.abort('connectionclosed')
      },
      { times: 1 }
    )
    await page.getByTestId(`zine-menu-${id}`).click()
    await page.getByRole('menuitem', { name: 'Duplicate', exact: true }).click()
    const retry = page.getByRole('button', { name: 'Retry copy', exact: true })
    await page.assertVisible(retry)
    await page.reload()
    await page.assertVisible(retry)
    await retry.click()
    await page.assertVisible(page.getByText('Fanzine duplicated', { exact: true }))
    await page.assertTextContains(meter, '4MB / 50MB')
    await page.assertElementsCount(page.getByRole('article'), 2)

    const copy = copyId(await owner.quota(), id)
    await page.getByTestId(`zine-menu-${id}`).click()
    await page.getByRole('menuitem', { name: 'Delete', exact: true }).click()
    await page.getByRole('button', { name: 'Delete fanzine', exact: true }).click()
    await page.assertTextContains(meter, '2MB / 50MB')
    const loaded = page.waitForResponse(
      route('zine_draft_assets.show', { zine_id: copy, sha256: hash })
    )
    await page.getByRole('article').getByRole('heading').getByRole('link').click()
    const response = await loaded
    assert.deepEqual(await response.body(), photo)
  })

  test('refreshes a stale library entry before allowing a new Duplicate attempt', async ({
    assert,
    browserContext,
    route,
    visit,
  }) => {
    useFakeDisk()
    const owner = await library()
    const { id } = await owner.createImageDraft()
    await browserContext.loginAs(owner.user)
    const page = await visit(route('localized.zines.index', { locale: 'en' }))
    const more = page.getByTestId(`zine-menu-${id}`)
    const duplicate = page.getByRole('menuitem', { name: 'Duplicate', exact: true })
    assert.equal(await status(owner.save(undefined, id)), 200)
    await more.click()
    await duplicate.click()
    await page.assertVisible(
      page.getByText('This fanzine changed. Review the latest version before duplicating it.', {
        exact: true,
      })
    )
    await page.assertNotExists(page.getByRole('button', { name: 'Retry copy', exact: true }))
    await page.assertElementsCount(page.getByRole('article'), 1)
    await more.click()
    await duplicate.click()
    await page.assertElementsCount(page.getByRole('article'), 2)
    await page.assertTextContains(
      page.getByRole('meter', { name: 'Image storage', exact: true }),
      '0B / 50MB'
    )
  })

  test('recovers a full library with Retry copy in {locale}')
    .with([
      {
        locale: 'es',
        duplicate: 'Duplicar',
        retry: 'Reintentar copia',
        remove: 'Eliminar',
        confirm: 'Eliminar fanzine',
      },
      {
        locale: 'fr',
        duplicate: 'Dupliquer',
        retry: 'Réessayer la copie',
        remove: 'Supprimer',
        confirm: 'Supprimer le fanzine',
      },
      {
        locale: 'pt-br',
        duplicate: 'Duplicar',
        retry: 'Tentar copiar de novo',
        remove: 'Excluir',
        confirm: 'Excluir fanzine',
      },
    ] as const)
    .run(
      async ({ browserContext, visit, route }, { locale, duplicate, retry, remove, confirm }) => {
        useFakeDisk()
        const owner = await library()
        const source = await owner.createImageDraft()
        const spare = await owner.createImageDraft()
        await seedAssetsSummingToBytes(owner.user, 50 * 1024 * 1024 - source.bytes - spare.bytes)
        await browserContext.loginAs(owner.user)
        const page = await visit(
          locale === 'es' ? route('zines.index') : route('localized.zines.index', { locale })
        )
        await page.getByTestId(`zine-menu-${source.id}`).click()
        await page.getByRole('menuitem', { name: duplicate, exact: true }).click()
        const retryCopy = page.getByRole('button', { name: retry, exact: true })
        await page.assertVisible(retryCopy)
        await page.assertElementsCount(page.getByRole('article'), 2)
        await page.getByTestId(`zine-menu-${spare.id}`).click()
        await page.getByRole('menuitem', { name: remove, exact: true }).click()
        await page.getByRole('button', { name: confirm, exact: true }).click()
        await page.assertElementsCount(page.getByRole('article'), 1)
        await retryCopy.click()
        await page.assertElementsCount(page.getByRole('article'), 2)
        await page.assertNotExists(retryCopy)
      }
    )

  test('flashes an English confirmation when duplicating a zine from the English dashboard', async ({
    browserContext,
    visit,
    route,
  }) => {
    const user = await UserFactory.create()
    const zine = await createDraftZineForUser(user, 'Edición uno', { locale: 'es' })
    await browserContext.loginAs(user)

    const page = await visit(route('localized.zines.index', { locale: 'en' }))
    await page.getByTestId(`zine-menu-${zine.id}`).click()
    await page.getByRole('menuitem', { name: 'Duplicate', exact: true }).click()

    await page.assertVisible(page.getByText('Fanzine duplicated', { exact: true }))
    await page.assertNotExists(page.getByText('Fanzine duplicado', { exact: true }))
  })

  test('uses the UI locale for the copy title when duplicating a zine without a document locale', async ({
    browserContext,
    visit,
    route,
  }) => {
    const user = await UserFactory.create()
    const zine = await createDraftZineForUser(user, 'Loose Sketch', { locale: null })
    await browserContext.loginAs(user)

    const page = await visit(route('localized.zines.index', { locale: 'en' }))
    await page.getByTestId(`zine-menu-${zine.id}`).click()
    await page.getByRole('menuitem', { name: 'Duplicate', exact: true }).click()

    await page.assertVisible(
      page.getByRole('heading', { name: 'Loose Sketch (copy)', exact: true })
    )
    await page.assertNotExists(
      page.getByRole('heading', { name: 'Loose Sketch (copia)', exact: true })
    )
  })

  test('duplicates beyond {count} fanzines from My fanzines on {plan}')
    .with(formerFanzineLimits)
    .run(async ({ browserContext, visit, route }, { count, grant }) => {
      const user = await UserFactory.create()
      await grant?.(user)
      await seedDraftZinesForUser(user, count)
      await browserContext.loginAs(user)
      const page = await visit(route('localized.zines.index', { locale: 'en' }))
      const title = `Seeded Zine #${count}`
      const card = page.getByRole('article').filter({ hasText: title })
      await card.getByRole('button', { name: 'More options', exact: true, expanded: false }).click()
      await page.getByRole('menuitem', { name: 'Duplicate', exact: true }).click()
      await page.assertVisible(page.getByText(`Fanzines (${count + 1})`, { exact: true }))
      await page.reload()
      await page.assertVisible(page.getByRole('heading', { name: `${title} (copy)`, exact: true }))
    })
})
