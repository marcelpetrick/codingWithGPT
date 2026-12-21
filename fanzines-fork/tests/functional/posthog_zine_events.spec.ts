import string from '@adonisjs/core/helpers/string'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { urlFor } from '@adonisjs/core/services/url_builder'
import { useFakeDisk } from '#tests/helpers/drive'
import limiter from '@adonisjs/limiter/services/main'
import ZinePublication from '#models/zine_publication'
import { ZinePublicationStatus } from '#values/zine_publication_status'
import { ZineVisibility } from '#values/zine_visibility'
import { useFakePostHog } from '#tests/helpers/fake_posthog'
import {
  TINY_PNG_BYTES,
  createDraftZineForUser,
  createSampleZineDocument,
  setupPublishedZine,
  signInTestUser,
} from '#tests/helpers/zine_fixtures'

const baseOrigin = `http://${process.env.HOST ?? '127.0.0.1'}:${process.env.PORT}`

test.group('PostHog zine and publishing server events', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.teardown(() => limiter.clear(['memory']))

  test('captures zine_cloud_created with bounded non-PII metadata when creating a cloud zine', async ({
    assert,
  }) => {
    useFakeDisk()
    const fakePostHog = useFakePostHog()
    const { user, headers } = await signInTestUser(baseOrigin, 'create@example.com')
    fakePostHog.events = []

    const document = createSampleZineDocument({ title: 'Secret Private Title' })
    const res = await fetch(`${baseOrigin}${urlFor.post('zines.store').url}`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Secret Private Title',
        locale: 'en',
        document: JSON.stringify(document),
      }),
    })

    assert.equal(res.status, 200)
    assert.lengthOf(fakePostHog.events, 1)

    const [event] = fakePostHog.events
    assert.equal(event.distinctId, String(user.id))
    assert.equal(event.event, 'zine_cloud_created')
    assert.deepEqual(event.properties, {
      app: 'fanzines',
      surface: 'server',
      format: 'mini-8',
      paper_size: 'a4',
      locale: 'en',
      element_count: 1,
      filled_page_count: 1,
      has_cover: false,
    })
    assert.notProperty(event.properties ?? {}, 'title')
  })

  test('does not capture a PostHog event on autosave zine updates', async ({ assert }) => {
    useFakeDisk()
    const fakePostHog = useFakePostHog()
    const { user, headers } = await signInTestUser(baseOrigin, 'update@example.com')
    const zine = await createDraftZineForUser(user, 'Draft One')
    fakePostHog.events = []

    const res = await fetch(`${baseOrigin}${urlFor.patch('zines.update', { id: zine.id }).url}`, {
      method: 'PATCH',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Draft One Revised',
        expectedVersion: 1,
      }),
    })

    assert.equal(res.status, 200)
    assert.lengthOf(fakePostHog.events, 0)
  })

  test('captures zine_cloud_deleted with was_published true for a live published zine', async ({
    assert,
  }) => {
    useFakeDisk()
    const fakePostHog = useFakePostHog()
    const { user, headers } = await signInTestUser(baseOrigin, 'delete-published@example.com')

    const { zine: publishedZine } = await setupPublishedZine({ title: 'Published Draft' })
    publishedZine.userId = user.id
    await publishedZine.save()
    await ZinePublication.query().where('zineId', publishedZine.id).update({ userId: user.id })
    fakePostHog.events = []

    const res = await fetch(
      `${baseOrigin}${urlFor.delete('zines.destroy', { id: publishedZine.id }).url}`,
      { method: 'DELETE', headers, redirect: 'manual' }
    )

    assert.equal(res.status, 302)
    assert.lengthOf(fakePostHog.events, 1)
    assert.equal(fakePostHog.events[0].distinctId, String(user.id))
    assert.equal(fakePostHog.events[0].event, 'zine_cloud_deleted')
    assert.deepEqual(fakePostHog.events[0].properties, {
      app: 'fanzines',
      surface: 'server',
      format: 'mini-8',
      paper_size: 'a4',
      was_published: true,
    })
  })

  test('captures zine_cloud_deleted with was_published false for an already-unpublished zine', async ({
    assert,
  }) => {
    useFakeDisk()
    const fakePostHog = useFakePostHog()
    const { user, headers } = await signInTestUser(baseOrigin, 'delete-unpublished@example.com')

    const { zine, publication } = await setupPublishedZine({ title: 'Previously Published' })
    zine.userId = user.id
    await zine.save()
    publication.userId = user.id
    publication.status = ZinePublicationStatus.UNPUBLISHED
    await publication.save()
    fakePostHog.events = []

    const res = await fetch(`${baseOrigin}${urlFor.delete('zines.destroy', { id: zine.id }).url}`, {
      method: 'DELETE',
      headers,
      redirect: 'manual',
    })

    assert.equal(res.status, 302)
    assert.lengthOf(fakePostHog.events, 1)
    assert.equal(fakePostHog.events[0].event, 'zine_cloud_deleted')
    assert.equal(fakePostHog.events[0].properties?.was_published, false)
  })

  test('captures zine_cloud_asset_uploaded once for a new asset and skips deduplicated re-uploads', async ({
    assert,
  }) => {
    useFakeDisk()
    const fakePostHog = useFakePostHog()
    const { user, headers } = await signInTestUser(baseOrigin, 'asset@example.com')
    fakePostHog.events = []

    const firstForm = new FormData()
    const session = string.uuid()
    firstForm.append('uploadSession', session)
    firstForm.append('file', new Blob([TINY_PNG_BYTES], { type: 'image/png' }), 'pixel.png')

    const firstRes = await fetch(`${baseOrigin}${urlFor.post('zine_assets.store').url}`, {
      method: 'POST',
      headers,
      body: firstForm,
    })
    assert.equal(firstRes.status, 200)

    const secondForm = new FormData()
    secondForm.append('uploadSession', session)
    secondForm.append('file', new Blob([TINY_PNG_BYTES], { type: 'image/png' }), 'pixel-copy.png')

    const secondRes = await fetch(`${baseOrigin}${urlFor.post('zine_assets.store').url}`, {
      method: 'POST',
      headers,
      body: secondForm,
    })
    assert.equal(secondRes.status, 200)

    assert.lengthOf(fakePostHog.events, 1)
    const [event] = fakePostHog.events
    assert.equal(event.distinctId, String(user.id))
    assert.equal(event.event, 'zine_cloud_asset_uploaded')
    assert.deepEqual(event.properties, {
      app: 'fanzines',
      surface: 'server',
      mime_type: 'image/png',
      bytes: TINY_PNG_BYTES.byteLength,
    })
  })

  test('captures zine_published when publishing a zine', async ({ assert }) => {
    useFakeDisk()
    const fakePostHog = useFakePostHog()
    const { user, headers } = await signInTestUser(baseOrigin, 'publish@example.com')
    const zine = await createDraftZineForUser(user, 'Public Zine')
    fakePostHog.events = []

    const res = await fetch(
      `${baseOrigin}${urlFor.post('zine_publications.store', { zine_id: zine.id }).url}`,
      {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expectedVersion: zine.version,
          expectedRevision: 0,
          title: 'Public Zine',
          allowDownloadFanzine: true,
        }),
      }
    )

    assert.equal(res.status, 200)
    assert.lengthOf(fakePostHog.events, 1)
    assert.equal(fakePostHog.events[0].distinctId, String(user.id))
    assert.equal(fakePostHog.events[0].event, 'zine_published')
    assert.deepEqual(fakePostHog.events[0].properties, {
      app: 'fanzines',
      surface: 'server',
      visibility: ZineVisibility.UNLISTED,
      allow_download_fanzine: true,
      has_cover: false,
      has_og_image: false,
    })
  })

  test('captures zine_unpublished when unpublishing a live publication', async ({ assert }) => {
    useFakeDisk()
    const fakePostHog = useFakePostHog()
    const { user, headers } = await signInTestUser(baseOrigin, 'unpublish@example.com')

    const { zine, publication } = await setupPublishedZine({ title: 'Live Zine' })
    zine.userId = user.id
    await zine.save()
    publication.userId = user.id
    await publication.save()
    fakePostHog.events = []

    const res = await fetch(
      `${baseOrigin}${urlFor.delete('zine_publications.destroy', { zine_id: zine.id }).url}`,
      {
        method: 'DELETE',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ expectedRevision: 1, confirmRemoval: true }),
      }
    )

    assert.equal(res.status, 200)
    assert.lengthOf(fakePostHog.events, 1)
    assert.equal(fakePostHog.events[0].distinctId, String(user.id))
    assert.equal(fakePostHog.events[0].event, 'zine_unpublished')
    assert.deepEqual(fakePostHog.events[0].properties, {
      app: 'fanzines',
      surface: 'server',
    })
  })

  test('skips zine_unpublished when deleting an already-unpublished publication', async ({
    assert,
  }) => {
    useFakeDisk()
    const fakePostHog = useFakePostHog()
    const { user, headers } = await signInTestUser(baseOrigin, 'already-unpublished@example.com')

    const { zine, publication } = await setupPublishedZine({ title: 'Already Unpublished' })
    zine.userId = user.id
    await zine.save()
    publication.userId = user.id
    publication.status = ZinePublicationStatus.UNPUBLISHED
    await publication.save()
    fakePostHog.events = []

    const res = await fetch(
      `${baseOrigin}${urlFor.delete('zine_publications.destroy', { zine_id: zine.id }).url}`,
      {
        method: 'DELETE',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ expectedRevision: 1, confirmRemoval: true }),
      }
    )

    assert.equal(res.status, 409)
    assert.lengthOf(fakePostHog.events, 0)
  })

  test('skips zine_unpublished when deleting a taken-down publication', async ({ assert }) => {
    useFakeDisk()
    const fakePostHog = useFakePostHog()
    const { user, headers } = await signInTestUser(baseOrigin, 'taken-down@example.com')

    const { zine, publication } = await setupPublishedZine({ title: 'Taken Down' })
    zine.userId = user.id
    await zine.save()
    publication.userId = user.id
    publication.status = ZinePublicationStatus.TAKEN_DOWN
    await publication.save()
    fakePostHog.events = []

    const res = await fetch(
      `${baseOrigin}${urlFor.delete('zine_publications.destroy', { zine_id: zine.id }).url}`,
      {
        method: 'DELETE',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ expectedRevision: 1, confirmRemoval: true }),
      }
    )

    assert.equal(res.status, 409)
    assert.lengthOf(fakePostHog.events, 0)
  })
})
