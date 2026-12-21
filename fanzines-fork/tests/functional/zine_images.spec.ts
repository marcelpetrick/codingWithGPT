import { mock } from 'node:test'
import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { urlFor } from '@adonisjs/core/services/url_builder'
import drive from '@adonisjs/drive/services/main'
import limiter from '@adonisjs/limiter/services/main'
import db from '@adonisjs/lucid/services/db'
import Role from '#models/role'
import { useFakeDisk } from '#tests/helpers/drive'
import { extractInertiaPageFromHtml } from '#tests/helpers/entitlement_fixtures'
import type { Data } from '../../.adonisjs/client/data.js'
import {
  createSampleZineDocument,
  setupPublishedZine,
  TINY_PNG_BYTES,
} from '#tests/helpers/zine_fixtures'
import { ZinePublicationStatus } from '#values/zine_publication_status'
import {
  setupImageDraft,
  setupLegacyImage,
  setupOwnedImage,
  setupSwitchedImage,
  useR2ImageSigning,
} from '#tests/helpers/r2_images'
import { library, status as responseStatus } from '#tests/helpers/image_quota'

const origin = `http://${process.env.HOST}:${process.env.PORT}`

test.group('Zine images', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => () => limiter.clear(['memory']))

  test('a second owner with a matching image cannot use the {surface} route')
    .with([
      { surface: 'draft', expected: 404 },
      { surface: 'admin preview', expected: 403 },
    ])
    .run(async ({ assert }, { surface, expected }) => {
      using disk = drive.fake('fs')
      const { owner } = await setupImageDraft(disk)
      const { id, hash } = await setupOwnedImage(owner)
      const other = await library('other@example.com')
      await setupOwnedImage(other)
      useR2ImageSigning()
      const path = urlFor(
        surface === 'draft' ? 'zine_draft_assets.show' : 'admin_zine_assets.show',
        { zine_id: id, sha256: hash }
      )
      const denied = await other.request(path, 'GET')
      assert.equal(denied.status, expected)
      assert.isNull(denied.headers.get('location'))
    })

  test('a {viewer} requesting a previous published image receives {expected}')
    .with([
      { viewer: 'guest', expected: 404 },
      { viewer: 'second owner', expected: 404 },
      { viewer: 'moderator', expected: 302 },
      { viewer: 'creator', expected: 302 },
    ])
    .run(async ({ assert }, { viewer, expected }) => {
      using disk = drive.fake('fs')
      const { owner } = await setupImageDraft(disk)
      const { id, hash, storageKey } = await setupOwnedImage(owner)
      const published = await owner.publish(id)
      const {
        data: { publicId },
      } = (await published.json()) as { data: Data.ZinePublication }
      await owner.retainPreviousPublication(id)
      const visitor = viewer === 'creator' ? owner : await library('visitor@example.com')
      if (viewer === 'second owner') await setupOwnedImage(visitor)
      if (viewer === 'moderator') await visitor.user.assignRole(await Role.ensureAdmin())
      useR2ImageSigning()
      const path = urlFor('published_zine_assets.show', { publicId, sha256: hash })
      const response =
        viewer === 'guest'
          ? await fetch(origin + path, { redirect: 'manual' })
          : await visitor.request(path, 'GET')
      assert.equal(response.status, expected)
      if (expected === 404) {
        assert.isNull(response.headers.get('location'))
        return
      }
      assert.equal(
        new URL(response.headers.get('location')!).pathname,
        '/test-images/' + storageKey
      )
    })

  test('a file switched before independent accounting keeps its charge through removal and retry', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await library()
    const { hash, id, bytes } = await setupSwitchedImage(owner)
    assert.equal(await responseStatus(owner.upload('png', undefined, id)), 200)
    assert.equal(await responseStatus(owner.save(undefined, id)), 200)
    const pending = await owner.quota()
    assert.equal(pending.pending?.raw, bytes)
    assert.equal(await responseStatus(owner.save(hash, id, 2)), 200)
    const restored = await owner.quota()
    assert.isNull(restored.pending)
    assert.equal(restored.usedBytes.raw, bytes)
    assert.equal(restored.projects[id].reclaimable.raw, bytes)
  })

  test('a staged file cannot replace the shared original before the ownership switch', async ({
    assert,
  }) => {
    using disk = drive.fake('fs')
    const { owner, hash, id } = await setupImageDraft(disk)
    // flow-allow flow-design-tests: only the migration stages an unverified file before switching reads.
    await db.table('zine_asset_files').insert({
      user_id: owner.user.id,
      zine_id: id,
      sha256: hash,
      storage_key: 'staged.png',
      created_at: DateTime.now().toSQL(),
    })
    const response = await owner.readImage(id, hash)
    assert.equal(response.status, 200)
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), TINY_PNG_BYTES)
    assert.equal(await responseStatus(owner.upload('png', undefined, id)), 200)
    disk.assertMissing('staged.png')
  })

  test('a missing stored object never falls back to the shared original', async ({ assert }) => {
    using disk = drive.fake('fs')
    const { owner } = await setupImageDraft(disk)
    const { id, hash, storageKey } = await setupOwnedImage(owner)
    await disk.delete(storageKey)
    assert.equal(await responseStatus(owner.readImage(id, hash)), 404)
  })

  test('a missing owned file record never falls back to a matching sibling or shared original', async ({
    assert,
  }) => {
    using disk = drive.fake('fs')
    const { owner, hash } = await setupImageDraft(disk)
    await setupOwnedImage(owner)
    const { id } = await setupLegacyImage(owner)
    const published = await owner.publish(id)
    const {
      data: { publicId },
    } = (await published.json()) as { data: Data.ZinePublication }
    // flow-allow flow-design-tests: a missing file record after migration cannot be created through the editor.
    await owner.user
      .related('zines')
      .query()
      .where('id', id)
      .update({ ownedImagesAt: DateTime.now().toSQL() })
    const readerUrl = origin + urlFor('published_zine_assets.show', { publicId, sha256: hash })
    assert.equal(await responseStatus(owner.readImage(id, hash)), 404)
    assert.equal(await responseStatus(fetch(readerUrl)), 404)
    useR2ImageSigning()
    const reader = await fetch(origin + urlFor('published_zines.show', { publicId }))
    const { props } = extractInertiaPageFromHtml<{
      publication: Data.ZinePublication.Variants['forReader']
    }>(await reader.text())
    assert.notProperty(props.publication.signedAssetUrls, hash)
    const renewed = await fetch(readerUrl, { redirect: 'manual' })
    assert.equal(renewed.status, 404)
    assert.isNull(renewed.headers.get('location'))
  })

  test('the original {surface} URL requires a fresh access check')
    .with([{ surface: 'editor' }, { surface: 'library cover' }, { surface: 'reader' }])
    .run(async ({ assert }, { surface }) => {
      using disk = drive.fake('fs')
      const { owner, hash } = await setupImageDraft(disk)
      const cover = new Blob([TINY_PNG_BYTES], { type: 'image/png' })
      await owner.upload()
      const saved = await owner.save(hash, undefined, 1, undefined, cover)
      const {
        data: { id, coverUrl },
      } = (await saved.json()) as { data: Data.Zine.Variants['forSaveResult'] }
      const published = await owner.publish(id)
      const {
        data: { publicId },
      } = (await published.json()) as { data: Data.ZinePublication }
      const image = await (surface === 'reader'
        ? fetch(origin + urlFor('published_zine_assets.show', { publicId, sha256: hash }))
        : surface === 'library cover'
          ? owner.request(coverUrl!, 'GET')
          : owner.readImage(id, hash))
      assert.equal(image.status, 200)
      assert.include(image.headers.get('cache-control') ?? '', 'no-store')
    })

  test('an owned fanzine cannot attach an image that only another fanzine has', async ({
    assert,
  }) => {
    using disk = drive.fake('fs')
    const { owner } = await setupImageDraft(disk)
    const { id, hash } = await setupOwnedImage(owner)
    const uploaded = await owner.upload('jpeg')
    const { data: image } = (await uploaded.json()) as { data: Data.ZineAsset }
    const sibling = await owner.save(image.sha256)
    assert.equal(sibling.status, 200)
    const update = await owner.save(image.sha256, id)
    assert.equal(update.status, 422)
    const error = (await update.json()) as { message: string }
    assert.include(error.message, 'Una imagen no está disponible para este fanzine.')
    const original = await owner.readImage(id, hash)
    assert.deepEqual(Buffer.from(await original.arrayBuffer()), TINY_PNG_BYTES)
    assert.equal(await responseStatus(owner.readImage(id, image.sha256)), 404)
  })

  test('a published {$self} fill is enough to authorize its image')
    .with(['rect', 'circle'] as const)
    .run(async ({ assert }, type) => {
      using disk = drive.fake('fs')
      const { owner, id, hash, storageKey } = await setupImageDraft(disk)
      const document = createSampleZineDocument({ assetSha256: hash })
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
      const form = new FormData()
      form.append('expectedVersion', '1')
      form.append('document', JSON.stringify(document))
      assert.equal(
        await responseStatus(
          owner.request(urlFor.patch('zines.update', { id }).url, 'PATCH', form)
        ),
        200
      )
      const published = await owner.publish(id, undefined, { version: 2 })
      assert.equal(published.status, 200)
      const {
        data: { publicId },
      } = (await published.json()) as { data: Data.ZinePublication.Variants['forSharing'] }
      useR2ImageSigning()
      const reader = await fetch(origin + urlFor('published_zines.show', { publicId }))
      const { props } = extractInertiaPageFromHtml<{
        publication: Data.ZinePublication.Variants['forReader']
      }>(await reader.text())
      assert.equal(
        new URL(props.publication.signedAssetUrls[hash]).pathname,
        '/test-images/' + storageKey
      )
    })

  test('legacy {scenario} grants no reader access or asset metadata')
    .with([
      { scenario: 'unused entry' },
      { scenario: 'fill on text' },
      { scenario: 'mismatched asset ID' },
    ])
    .run(async ({ assert }, { scenario }) => {
      using disk = drive.fake('fs')
      const { owner, id, hash } = await setupImageDraft(disk)
      await owner.publish(id)
      const snapshot = await owner.user
        .related('zinePublications')
        .query()
        .where('zineId', id)
        .firstOrFail()
      const { publicId } = snapshot
      // flow-allow flow-design-tests: only stored legacy data can have stale metadata that current saves strip.
      const document = structuredClone(snapshot.document!)
      document.assets[hash].fileName = 'unplaced-photo.png'
      if (scenario === 'mismatched asset ID') {
        document.assets[hash].id = 'a'.repeat(64)
      } else {
        const [text, image] = document.pages[0].elements
        if (scenario === 'fill on text') Object.assign(text, { fillImage: image })
        document.pages[0].elements = [text]
      }
      await snapshot.merge({ document }).save()
      useR2ImageSigning()
      const reader = await fetch(origin + urlFor('published_zines.show', { publicId }))
      const { props } = extractInertiaPageFromHtml<{
        publication: Data.ZinePublication.Variants['forReader']
      }>(await reader.text())
      assert.notProperty(props.publication.signedAssetUrls, hash)
      assert.notProperty(props.publication.assetUrls, hash)
      assert.notProperty(props.publication.document.assets, hash)
      const image = await fetch(
        origin + urlFor('published_zine_assets.show', { publicId, sha256: hash }),
        { redirect: 'manual' }
      )
      assert.equal(image.status, 404)
      assert.isNull(image.headers.get('location'))
    })

  test('serves the owned {access} for the {surface}')
    .with(
      ['editor', 'admin preview', 'reader'].flatMap((surface) => [
        { surface, access: 'original' },
        { surface, access: 'renewal' },
      ])
    )
    .run(async ({ assert }, { surface, access }) => {
      using disk = drive.fake('fs')
      const { owner, storageKey: sharedKey } = await setupImageDraft(disk)
      const { id, hash, storageKey } = await setupOwnedImage(owner)
      // Only the independent file is available. The shared record still exists.
      await disk.delete(sharedKey)
      const published = await owner.publish(id)
      const {
        data: { publicId },
      } = (await published.json()) as { data: Data.ZinePublication }
      const admin = await library('admin@example.com')
      await admin.user.assignRole(await Role.ensureAdmin())
      const path = {
        'editor': urlFor('zine_draft_assets.show', { zine_id: id, sha256: hash }),
        'admin preview': urlFor('admin_zine_assets.show', { zine_id: id, sha256: hash }),
        'reader': urlFor('published_zine_assets.show', { publicId, sha256: hash }),
      }[surface]!
      const read = () =>
        surface === 'reader'
          ? fetch(origin + path, { redirect: 'manual' })
          : (surface === 'editor' ? owner : admin).request(path, 'GET')
      if (access === 'original') {
        const original = await read()
        assert.equal(original.status, 200)
        assert.deepEqual(Buffer.from(await original.arrayBuffer()), TINY_PNG_BYTES)
        return
      }
      useR2ImageSigning()
      const renewed = await read()
      assert.equal(renewed.status, 302)
      const signed = new URL(renewed.headers.get('location')!)
      assert.equal(signed.pathname, '/test-images/' + storageKey)
      assert.equal(signed.searchParams.get('X-Amz-Expires'), '60')
    })

  test('signs the correct original in a mixed library', async ({ assert }) => {
    using disk = drive.fake('fs')
    const shared = await setupImageDraft(disk)
    const { owner, hash } = shared
    const owned = await setupOwnedImage(owner)
    const sibling = await setupOwnedImage(owner)
    const other = await library('another@example.com')
    const foreign = await setupOwnedImage(other)
    useR2ImageSigning()

    const signedPath = async (viewer: typeof owner, id: number) => {
      const page = await viewer.readPage(urlFor('zines.edit', { id }))
      const { props } = extractInertiaPageFromHtml<{ zine: Data.Zine.Variants['forEditor'] }>(
        await page.text()
      )
      return new URL(props.zine.signedAssetUrls[hash]).pathname
    }
    assert.equal(await signedPath(owner, shared.id), '/test-images/' + shared.storageKey)
    assert.equal(await signedPath(owner, owned.id), '/test-images/' + owned.storageKey)
    assert.equal(await signedPath(owner, sibling.id), '/test-images/' + sibling.storageKey)
    assert.equal(await signedPath(other, foreign.id), '/test-images/' + foreign.storageKey)
  })

  test('an independent file adds its own charge alongside a shared original', async ({
    assert,
  }) => {
    using disk = drive.fake('fs')
    const { owner, bytes } = await setupImageDraft(disk)
    const before = await owner.quota()
    assert.equal(before.usedBytes.raw, bytes)
    const independent = await setupOwnedImage(owner)
    const after = await owner.quota()
    assert.equal(after.usedBytes.raw, bytes + independent.bytes)
  })

  test('preloads the first cover image in the initial {surface} HTML on {storage}')
    .with([
      { surface: 'editor', storage: 'fs' },
      { surface: 'reader', storage: 'fs' },
      { surface: 'editor', storage: 'r2' },
      { surface: 'reader', storage: 'r2' },
    ])
    .run(async ({ assert }, { surface, storage }) => {
      using disk = drive.fake('fs')
      const { owner, id, hash } = await setupImageDraft(disk)
      let path = urlFor('zines.edit', { id })
      if (surface === 'reader') {
        const published = await owner.publish(id)
        const {
          data: { publicId },
        } = (await published.json()) as { data: Data.ZinePublication }
        path = urlFor('published_zines.show', { publicId })
      }
      if (storage === 'r2') useR2ImageSigning()
      const response = await owner.readPage(path)
      const html = await response.text()
      const { props } = extractInertiaPageFromHtml<{
        zine: Data.Zine.Variants['forEditor']
        publication: Data.ZinePublication.Variants['forReader']
      }>(html)
      const source = surface === 'editor' ? props.zine : props.publication
      const image = storage === 'r2' ? source.signedAssetUrls[hash] : source.assetUrls[hash]
      const [head] = html.split('</head>')
      const link = head.match(/<link\b[^>]*as="(?:image|fetch)"[^>]*>/)?.[0] ?? ''
      assert.include(link, surface === 'editor' ? 'as="fetch"' : 'as="image"')
      assert.include(link, 'rel="preload"')
      assert.include(link, 'crossorigin="anonymous"')
      assert.include(link.replaceAll('&amp;', '&'), `href="${image}"`)
    })

  test('encrypts the owner’s reader history for a {state} publication')
    .with([
      { state: 'withdrawn', status: ZinePublicationStatus.UNPUBLISHED },
      { state: 'taken down', status: ZinePublicationStatus.TAKEN_DOWN },
    ])
    .run(async ({ assert }, { status }) => {
      using disk = drive.fake('fs')
      const { owner, id } = await setupImageDraft(disk)
      await owner.publish(id)
      const publication = await owner.user
        .related('zinePublications')
        .query()
        .where('zineId', id)
        .firstOrFail()
      await publication.merge({ status }).save()
      useR2ImageSigning()
      const response = await owner.readPage(
        urlFor('published_zines.show', { publicId: publication.publicId })
      )
      const page = extractInertiaPageFromHtml(await response.text())
      assert.equal(page.component, 'zines/show')
      assert.isTrue(page.encryptHistory)
    })

  test('reuses private R2 image URLs for five minutes and rotates them at the boundary', async ({
    assert,
    cleanup,
  }) => {
    using disk = drive.fake('fs')
    const { owner, id, hash } = await setupImageDraft(disk)
    useR2ImageSigning()
    const start = Math.floor(Date.now() / 300000) * 300000
    mock.timers.enable({ apis: ['Date'], now: start })
    cleanup(() => mock.timers.reset())
    const readUrl = async () => {
      const response = await owner.readPage(urlFor('zines.edit', { id }))
      const { props } = extractInertiaPageFromHtml<{ zine: Data.Zine.Variants['forEditor'] }>(
        await response.text()
      )
      return props.zine.signedAssetUrls[hash]
    }
    const first = await readUrl()
    mock.timers.tick(299999)
    assert.equal(await readUrl(), first)
    mock.timers.tick(1)
    assert.notEqual(await readUrl(), first)
    assert.equal(new URL(first).searchParams.get('response-cache-control'), 'private, max-age=300')
  })

  test('signs only the current owner’s referenced draft images and keeps the editor URLs stable', async ({
    assert,
  }) => {
    using disk = drive.fake('fs')
    const { owner, id, hash, storageKey } = await setupImageDraft(disk)
    await owner.upload('jpeg')
    useR2ImageSigning()

    const response = await owner.readPage(urlFor('zines.edit', { id }))
    assert.include(response.headers.get('cache-control') ?? '', 'no-store')
    const html = await response.text()
    const {
      props: { zine },
    } = extractInertiaPageFromHtml<{ zine: Data.Zine.Variants['forEditor'] }>(html)
    const path = urlFor('zine_draft_assets.show', { zine_id: id, sha256: hash })
    assert.deepEqual(zine.assetUrls, { [hash]: path })
    assert.deepEqual(Object.keys(zine.signedAssetUrls), [hash])
    const signed = new URL(zine.signedAssetUrls[hash])
    assert.equal(signed.origin, 'https://r2.example.invalid')
    assert.equal(signed.pathname, '/test-images/' + storageKey)
    assert.equal(signed.searchParams.get('X-Amz-Expires'), '900')
    assert.isTrue(signed.searchParams.has('X-Amz-Signature'))
    assert.notInclude(JSON.stringify(zine.document), 'X-Amz-')
  })

  test('renews a draft image through a short-lived redirect for its owner', async ({ assert }) => {
    using disk = drive.fake('fs')
    const { owner, id, hash, storageKey } = await setupImageDraft(disk)
    useR2ImageSigning()
    const refresh = await owner.readImage(id, hash)
    assert.equal(refresh.status, 302)
    assert.include(refresh.headers.get('cache-control') ?? '', 'no-store')
    const signed = new URL(refresh.headers.get('location')!)
    assert.equal(signed.pathname, '/test-images/' + storageKey)
    assert.equal(signed.searchParams.get('X-Amz-Expires'), '60')
  })

  test('denies access to another owner’s {$self} even with a matching image hash')
    .with(['editor', 'image'] as const)
    .run(async ({ assert }, surface) => {
      using disk = drive.fake('fs')
      const { id, hash } = await setupImageDraft(disk)
      const other = await library('other@example.com')
      await other.createImageDraft()
      useR2ImageSigning()
      const denied =
        surface === 'editor'
          ? await other.readPage(urlFor('zines.edit', { id }))
          : await other.readImage(id, hash)
      assert.equal(denied.status, 404)
      assert.isNull(denied.headers.get('location'))
    })

  test('signs the library preview and preserves the versioned cover fallback', async ({
    assert,
  }) => {
    using disk = drive.fake('fs')
    const owner = await library()
    const cover = new Blob([TINY_PNG_BYTES], { type: 'image/png' })
    const created = await owner.save(undefined, undefined, 1, undefined, cover)
    const { data: draft } = (await created.json()) as { data: Data.Zine.Variants['forSaveResult'] }
    const record = await owner.user.related('zines').query().where('id', draft.id).firstOrFail()
    disk.assertExists(record.coverKey!)
    useR2ImageSigning()
    const response = await owner.readPage(urlFor('zines.index'))
    assert.include(response.headers.get('cache-control') ?? '', 'no-store')
    const { props } = extractInertiaPageFromHtml<{
      zines: { data: Data.Zine.Variants['forLibrary'][] }
    }>(await response.text())
    const [card] = props.zines.data
    assert.equal(
      card.coverUrl,
      urlFor('zine_covers.show', { id: draft.id }, { qs: { v: draft.version } })
    )
    const signed = new URL(card.signedCoverUrl!)
    assert.equal(signed.pathname, '/test-images/' + record.coverKey)
    assert.isTrue(signed.searchParams.has('X-Amz-Signature'))
    assert.equal(signed.searchParams.get('X-Amz-Expires'), '900')
  })

  test('signs the published snapshot even after the owner edits the draft', async ({ assert }) => {
    using disk = drive.fake('fs')
    const { owner, id, hash, storageKey } = await setupImageDraft(disk)
    const form = new FormData()
    form.append('cover', new Blob([TINY_PNG_BYTES], { type: 'image/png' }), 'cover.png')
    const publication = await owner.publish(id, form)
    const {
      data: { publicId },
    } = (await publication.json()) as { data: Data.ZinePublication }
    const replacement = await owner.upload('jpeg', undefined, id)
    const { data: next } = (await replacement.json()) as { data: Data.ZineAsset }
    const saved = await owner.save(next.sha256, id)
    assert.equal(saved.status, 200)
    useR2ImageSigning()

    const page = await fetch(origin + urlFor('published_zines.show', { publicId }))
    assert.include(page.headers.get('cache-control') ?? '', 'no-store')
    const html = await page.text()
    const {
      props: { publication: reader },
    } = extractInertiaPageFromHtml<{ publication: Data.ZinePublication.Variants['forReader'] }>(
      html
    )
    assert.deepEqual(Object.keys(reader.signedAssetUrls), [hash])
    const imageUrl = new URL(reader.signedAssetUrls[hash])
    assert.equal(imageUrl.pathname, '/test-images/' + storageKey)
    assert.isTrue(imageUrl.searchParams.has('X-Amz-Signature'))
    assert.isTrue(new URL(reader.signedCoverUrl!).searchParams.has('X-Amz-Signature'))
    assert.notInclude(JSON.stringify(reader.document), 'X-Amz-')
  })

  test('blocks direct requests for images outside the published snapshot', async ({ assert }) => {
    using disk = drive.fake('fs')
    const { owner, id } = await setupImageDraft(disk)
    const published = await owner.publish(id)
    const {
      data: { publicId },
    } = (await published.json()) as { data: Data.ZinePublication }
    const replacement = await owner.upload('jpeg', undefined, id)
    const { data: next } = (await replacement.json()) as { data: Data.ZineAsset }
    useR2ImageSigning()
    const absent = await fetch(
      origin + urlFor('published_zine_assets.show', { publicId, sha256: next.sha256 }),
      { redirect: 'manual' }
    )
    assert.equal(absent.status, 404)
    assert.isNull(absent.headers.get('location'))
  })

  test('redirects published {$self} reads to R2 only while the snapshot is accessible')
    .with(['image', 'cover', 'social card'] as const)
    .run(async ({ assert }, kind) => {
      using disk = drive.fake('fs')
      const { owner, id, hash, storageKey } = await setupImageDraft(disk)
      const form = new FormData()
      const cover = new Blob([TINY_PNG_BYTES], { type: 'image/png' })
      form.append('cover', cover, 'cover.png')
      form.append('ogImage', cover, 'card.png')
      const published = await owner.publish(id, form)
      const {
        data: { publicId, coverUrl, ogImageUrl },
      } = (await published.json()) as { data: Data.ZinePublication }
      const publication = await owner.user
        .related('zinePublications')
        .query()
        .where('publicId', publicId)
        .firstOrFail()
      const [path, key] = {
        'image': [urlFor('published_zine_assets.show', { publicId, sha256: hash }), storageKey],
        'cover': [coverUrl!, publication.coverKey!],
        'social card': [ogImageUrl!, publication.ogImageKey!],
      }[kind]
      disk.assertExists(key)
      useR2ImageSigning()
      const url = new URL(path, origin)
      const response = await fetch(url, { redirect: 'manual' })
      assert.equal(response.status, 302)
      assert.include(response.headers.get('cache-control') ?? '', 'no-store')
      const signed = new URL(response.headers.get('location')!)
      assert.equal(signed.pathname, '/test-images/' + key)
      assert.isTrue(signed.searchParams.has('X-Amz-Signature'))
      assert.isFalse(signed.searchParams.has('v'))
      assert.equal(signed.searchParams.get('X-Amz-Expires'), '60')
      await owner.unpublish(id)
      const denied = await fetch(url, { redirect: 'manual' })
      assert.equal(denied.status, 404)
      assert.isNull(denied.headers.get('location'))
    })

  test('avoids immutable caching of a 404 when a published cover is missing from storage', async ({
    assert,
  }) => {
    using disk = drive.fake('fs')
    const { publication } = await setupPublishedZine()
    const coverKey = 'missing/cover.png'
    await publication.merge({ coverKey }).save()
    disk.assertMissing(coverKey)
    const path = urlFor('published_zine_covers.show', { publicId: publication.publicId })
    const response = await fetch(`${origin}${path}?v=cover`)
    assert.equal(response.status, 404)
    assert.notInclude(response.headers.get('cache-control') ?? '', 'immutable')
  })
})
