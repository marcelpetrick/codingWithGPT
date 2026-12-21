import { DateTime } from 'luxon'
import { test, timeTravel } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { urlFor } from '@adonisjs/core/services/url_builder'
import { useFakeDisk } from '#tests/helpers/drive'
import limiter from '@adonisjs/limiter/services/main'
import { library, status } from '#tests/helpers/image_quota'
import { publicationForm, readAsGuest } from '#tests/helpers/publication'
import type { Data } from '../../.adonisjs/client/data.js'
import {
  extractInertiaPageFromHtml,
  grantCanceledAnnualInGracePeriod,
  grantLapsedProAnnual,
  grantProAnnual,
  grantProLifetime,
  seedAssetsSummingToBytes,
  seedDraftZinesForUser,
} from '#tests/helpers/entitlement_fixtures'
import type { ZinesIndexTestProps } from '#tests/helpers/types'
import {
  TINY_PNG_BYTES,
  createDraftZineForUser,
  signInTestUser,
} from '#tests/helpers/zine_fixtures'

const baseOrigin = `http://${process.env.HOST ?? '127.0.0.1'}:${process.env.PORT}`
const FREE_BYTES_LIMIT = 50 * 1024 * 1024
const PRO_BYTES_LIMIT = 1024 * 1024 * 1024

test.group('User entitlements and image storage', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => () => limiter.clear(['memory']))

  test('only the Pro account can add an image beyond 50 MB', async ({ assert }) => {
    useFakeDisk()
    const free = await library('free@example.com')
    const pro = await library('pro@example.com')
    await grantProAnnual(pro.user)
    await seedAssetsSummingToBytes(free.user, FREE_BYTES_LIMIT)
    await seedAssetsSummingToBytes(pro.user, FREE_BYTES_LIMIT)

    assert.equal(await status(pro.upload()), 200)
    const proUsage = await pro.quota()
    assert.isAbove(proUsage.usedBytes.raw, FREE_BYTES_LIMIT)
    const rejected = await free.upload()
    assert.equal(rejected.status, 422)
    assert.include(await rejected.json(), {
      code: 'E_ZINE_QUOTA_EXCEEDED',
      quota: 'images',
      canUpgrade: true,
    })
    const freeUsage = await free.quota()
    assert.equal(freeUsage.usedBytes.raw, FREE_BYTES_LIMIT)
  })

  test('rejects an increase past 1 GB on Pro without offering an upgrade', async ({ assert }) => {
    useFakeDisk()
    const owner = await library()
    await grantProAnnual(owner.user)
    await seedAssetsSummingToBytes(owner.user, PRO_BYTES_LIMIT - 10)

    const rejected = await owner.upload()
    assert.equal(rejected.status, 422)
    assert.include(await rejected.json(), {
      code: 'E_ZINE_QUOTA_EXCEEDED',
      quota: 'images',
      canUpgrade: false,
    })
    const usage = await owner.quota()
    assert.equal(usage.usedBytes.raw, PRO_BYTES_LIMIT - 10)
  })

  test('creates a text-only fanzine above the Free image allowance after Pro ends', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await library()
    await grantLapsedProAnnual(owner.user)
    await seedAssetsSummingToBytes(owner.user, FREE_BYTES_LIMIT + 1)

    assert.equal(await status(owner.save()), 200)
    const usage = await owner.quota()
    assert.equal(usage.usedZines.raw, 1)
    assert.equal(usage.usedBytes.raw, FREE_BYTES_LIMIT + 1)
  })

  test('allows a lapsed Pro user above the free cap to edit and persist an existing zine', async ({
    assert,
  }) => {
    useFakeDisk()
    const { user, headers } = await signInTestUser(baseOrigin, 'lapsed-edit@example.com')
    await grantLapsedProAnnual(user)
    const target = await createDraftZineForUser(user, 'Original Archived Title')
    await seedAssetsSummingToBytes(user, FREE_BYTES_LIMIT + 1)
    await seedDraftZinesForUser(user, 11, 'Archived Zine')

    const updateRes = await fetch(
      `${baseOrigin}${urlFor.patch('zines.update', { id: target.id }).url}`,
      {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Still Editable', expectedVersion: 1 }),
      }
    )

    assert.equal(updateRes.status, 200)
    const saved = (await updateRes.json()) as { data: { title: string; version: number } }
    assert.equal(saved.data.title, 'Still Editable')
    assert.equal(saved.data.version, 2)
    const reopened = await fetch(baseOrigin + urlFor('zines.show', { id: target.id }), { headers })
    const { data } = (await reopened.json()) as { data: Data.Zine.Variants['forRecovery'] }
    assert.equal(data.version, 2)
    assert.equal(data.document.metadata.title, 'Still Editable')
  })

  test('a link shared beyond 200 fanzines stays readable above 50 MB after Pro ends', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await library()
    await grantCanceledAnnualInGracePeriod(owner.user, {
      currentPeriodEnd: DateTime.now().plus({ minutes: 5 }),
    })
    await seedDraftZinesForUser(owner.user, 200)
    await seedAssetsSummingToBytes(owner.user, FREE_BYTES_LIMIT)
    const { id, hash } = await owner.createImageDraft()
    const response = await owner.publish(id, publicationForm('Published before lapse'))
    assert.equal(response.status, 200)
    const { data } = (await response.json()) as { data: Data.ZinePublication }

    timeTravel('10m')
    const reader = await readAsGuest(data.sharePath)
    assert.equal(reader.title, 'Published before lapse')
    const image = await fetch(baseOrigin + reader.assetUrls[hash])
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), TINY_PNG_BYTES)
  })

  test('allows a lapsed Pro user above the free cap to delete an existing zine', async ({
    assert,
  }) => {
    useFakeDisk()
    const { user, headers } = await signInTestUser(baseOrigin, 'lapsed-delete@example.com')
    await grantLapsedProAnnual(user)
    const target = await createDraftZineForUser(user, 'Removable Zine')
    await seedAssetsSummingToBytes(user, FREE_BYTES_LIMIT + 1)
    await seedDraftZinesForUser(user, 11, 'Archived Zine')

    const deleteRes = await fetch(
      `${baseOrigin}${urlFor.delete('zines.destroy', { id: target.id }).url}`,
      {
        method: 'DELETE',
        headers,
        redirect: 'manual',
      }
    )
    assert.equal(deleteRes.status, 302)

    const removed = await fetch(baseOrigin + urlFor('zines.show', { id: target.id }), { headers })
    assert.equal(removed.status, 404)
  })

  test('returns Free plan limits and encrypted history on the zines index page', async ({
    assert,
  }) => {
    const { headers } = await signInTestUser(baseOrigin, 'props-free@example.com')

    const res = await fetch(`${baseOrigin}${urlFor('localized.zines.index', { locale: 'en' })}`, {
      headers: { Cookie: headers.Cookie, Accept: 'text/html' },
    })

    assert.equal(res.status, 200)
    const page = extractInertiaPageFromHtml<ZinesIndexTestProps>(await res.text())
    assert.isTrue(page.encryptHistory)
    assert.equal(page.props.plan?.plan, 'free')
    assert.equal(page.props.plan?.isPro, false)
    assert.isNull(page.props.plan?.billingKind)
    assert.equal(page.props.plan?.status, 'active')
    assert.equal(page.props.plan?.cancelAtPeriodEnd, false)
    assert.isNull(page.props.plan?.currentPeriodEnd)
    assert.equal(page.props.plan?.maxBytes.raw, FREE_BYTES_LIMIT)
  })

  test('returns Pro Annual plan details on the zines index page', async ({ assert }) => {
    const { user, headers } = await signInTestUser(baseOrigin, 'props-pro@example.com')
    await grantProAnnual(user)

    const res = await fetch(`${baseOrigin}${urlFor('localized.zines.index', { locale: 'en' })}`, {
      headers: { Cookie: headers.Cookie, Accept: 'text/html' },
    })

    assert.equal(res.status, 200)
    const page = extractInertiaPageFromHtml<ZinesIndexTestProps>(await res.text())
    assert.equal(page.props.plan?.plan, 'pro')
    assert.equal(page.props.plan?.isPro, true)
    assert.equal(page.props.plan?.billingKind, 'annual')
    assert.equal(page.props.plan?.status, 'active')
    assert.equal(page.props.plan?.cancelAtPeriodEnd, false)
    assert.exists(page.props.plan?.currentPeriodEnd?.formatted)
    assert.equal(page.props.plan?.maxBytes.raw, PRO_BYTES_LIMIT)
  })

  test('returns Pro Lifetime plan details on the zines index page', async ({ assert }) => {
    const { user, headers } = await signInTestUser(baseOrigin, 'props-lifetime@example.com')
    await grantProLifetime(user)

    const res = await fetch(`${baseOrigin}${urlFor('localized.zines.index', { locale: 'en' })}`, {
      headers: { Cookie: headers.Cookie, Accept: 'text/html' },
    })

    assert.equal(res.status, 200)
    const page = extractInertiaPageFromHtml<ZinesIndexTestProps>(await res.text())
    assert.equal(page.props.plan?.plan, 'pro')
    assert.equal(page.props.plan?.isPro, true)
    assert.equal(page.props.plan?.billingKind, 'lifetime')
    assert.equal(page.props.plan?.status, 'active')
    assert.equal(page.props.plan?.cancelAtPeriodEnd, false)
    assert.isNull(page.props.plan?.currentPeriodEnd)
    assert.equal(page.props.plan?.maxBytes.raw, PRO_BYTES_LIMIT)
  })

  test('returns canceled status, flag, and period end for a canceled annual plan in grace period', async ({
    assert,
  }) => {
    const { user, headers } = await signInTestUser(baseOrigin, 'props-canceled@example.com')
    await grantCanceledAnnualInGracePeriod(user)

    const res = await fetch(`${baseOrigin}${urlFor('localized.zines.index', { locale: 'en' })}`, {
      headers: { Cookie: headers.Cookie, Accept: 'text/html' },
    })

    assert.equal(res.status, 200)
    const page = extractInertiaPageFromHtml<ZinesIndexTestProps>(await res.text())
    assert.equal(page.props.plan?.plan, 'pro')
    assert.equal(page.props.plan?.isPro, true)
    assert.equal(page.props.plan?.billingKind, 'annual')
    assert.equal(page.props.plan?.status, 'canceled')
    assert.equal(page.props.plan?.cancelAtPeriodEnd, true)
    assert.exists(page.props.plan?.currentPeriodEnd?.formatted)
    assert.equal(page.props.plan?.maxBytes.raw, PRO_BYTES_LIMIT)
  })

  test('returns expired status and Free quotas for a lapsed Pro Annual user', async ({
    assert,
  }) => {
    const { user, headers } = await signInTestUser(baseOrigin, 'props-lapsed@example.com')
    await grantLapsedProAnnual(user)

    const res = await fetch(`${baseOrigin}${urlFor('localized.zines.index', { locale: 'en' })}`, {
      headers: { Cookie: headers.Cookie, Accept: 'text/html' },
    })

    assert.equal(res.status, 200)
    const page = extractInertiaPageFromHtml<ZinesIndexTestProps>(await res.text())
    assert.equal(page.props.plan?.plan, 'free')
    assert.equal(page.props.plan?.isPro, false)
    assert.equal(page.props.plan?.status, 'expired')
    assert.equal(page.props.plan?.cancelAtPeriodEnd, false)
    assert.isNull(page.props.plan?.billingKind)
    assert.isNull(page.props.plan?.currentPeriodEnd)
    assert.equal(page.props.plan?.maxBytes.raw, FREE_BYTES_LIMIT)
  })

  test('does not expose plan billing props on public unencrypted pages', async ({ assert }) => {
    const { user, headers } = await signInTestUser(baseOrigin, 'public-privacy@example.com')
    await grantProAnnual(user)

    const authedHomeRes = await fetch(
      `${baseOrigin}${urlFor('localized.home', { locale: 'en' })}`,
      {
        headers: { Cookie: headers.Cookie, Accept: 'text/html' },
      }
    )
    assert.equal(authedHomeRes.status, 200)
    const authedHomePage = extractInertiaPageFromHtml<ZinesIndexTestProps>(
      await authedHomeRes.text()
    )
    assert.isUndefined(authedHomePage.props.plan)

    const guestHomeRes = await fetch(`${baseOrigin}${urlFor('localized.home', { locale: 'en' })}`, {
      headers: { Accept: 'text/html' },
    })
    assert.equal(guestHomeRes.status, 200)
    const guestHomePage = extractInertiaPageFromHtml<ZinesIndexTestProps>(await guestHomeRes.text())
    assert.isUndefined(guestHomePage.props.plan)
  })
})
