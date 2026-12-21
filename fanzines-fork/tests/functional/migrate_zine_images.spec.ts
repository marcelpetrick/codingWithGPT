import { DateTime } from 'luxon'
import { test, timeTravel } from '@japa/runner'
import { urlFor } from '@adonisjs/core/services/url_builder'
import type { Data } from '../../.adonisjs/client/data.js'
import {
  createSampleZineDocument,
  createSolidPngBytes,
  TINY_PNG_BYTES,
} from '#tests/helpers/zine_fixtures'
import limiter from '@adonisjs/limiter/services/main'
import ace from '@adonisjs/core/services/ace'
import testUtils from '@adonisjs/core/services/test_utils'
import PruneZineAssets from '#commands/prune_zine_assets'
import MigrateZineImages from '#commands/migrate_zine_images'
import { useFakeDisk } from '#tests/helpers/drive'
import { library, status } from '#tests/helpers/image_quota'
import { fontLibrary, regular } from '#tests/helpers/my_fonts'
import db from '@adonisjs/lucid/services/db'
import { setupLegacyImage, setupSwitchedImage } from '#tests/helpers/r2_images'
import { FREE_MAX_ASSET_BYTES_PER_USER } from '#values/zine_limits'
import {
  applyImageMigration,
  setupMigratedLibraryAcrossBatches,
  setupMigratedPair,
  setupSharedPhotoAccess,
  setupOverLimitLibrary,
} from '#tests/helpers/image_migration'
import { seedAssetsSummingToBytes } from '#tests/helpers/entitlement_fixtures'

test.group('Migrate shared images', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => () => limiter.clear(['memory']))
  group.each.setup(() => {
    ace.ui.switchMode('raw')
    return () => ace.ui.switchMode('normal')
  })

  test('reports increases and newly over-limit accounts before changing any charges', async ({
    assert,
  }) => {
    const disk = useFakeDisk()
    const owner = await library()
    const { bytes, storageKey } = await setupLegacyImage(owner)
    await setupLegacyImage(owner)
    const limit = FREE_MAX_ASSET_BYTES_PER_USER
    await seedAssetsSummingToBytes(owner.user, limit - bytes)

    const report = await ace.create(MigrateZineImages, [])
    await report.exec()
    report.assertSucceeded()
    report.assertLogMatches(
      new RegExp(
        `"userId":${owner.user.id},"currentBytes":${limit},"projectedBytes":${limit + bytes},"limitBytes":${limit}`
      )
    )
    report.assertLogMatches(/"newlyOverLimit":1/)
    const unchanged = await owner.quota()
    assert.equal(unchanged.usedBytes.raw, limit)
    disk.assertExists(storageKey)
  })

  test('counts a library font once when projecting two independent copies of a legacy image', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await fontLibrary()
    const { bytes } = await setupLegacyImage(owner)
    await setupLegacyImage(owner)
    const limit = FREE_MAX_ASSET_BYTES_PER_USER
    await seedAssetsSummingToBytes(owner.user, limit - bytes - regular.length)
    assert.equal(await status(owner.add(regular)), 200)

    const report = await ace.create(MigrateZineImages, ['--user-id', String(owner.user.id)])
    await report.exec()
    report.assertSucceeded()
    report.assertLog(
      JSON.stringify({
        userId: owner.user.id,
        currentBytes: limit,
        projectedBytes: limit + bytes,
        limitBytes: limit,
        pendingLegacyUpload: false,
      })
    )
    report.assertLogMatches(/"newlyOverLimit":1/)
  })

  test('preserves image access for the {viewer} through migration')
    .with([
      { viewer: 'owner editing a draft', read: 'editor', expected: 200 },
      { viewer: 'public reader of a publication-only image', read: 'reader', expected: 200 },
      { viewer: 'owner of a previous private version', read: 'privatePreview', expected: 200 },
      { viewer: 'guest requesting a private preview', read: 'guestPreview', expected: 404 },
      {
        viewer: 'owner requesting a publication-only image through the draft',
        read: 'editedDraft',
        expected: 404,
      },
    ] as const)
    .run(async ({ assert }, { read, expected }) => {
      const disk = useFakeDisk()
      const photo = await setupSharedPhotoAccess()
      const checkAccess = async () => {
        const response = await photo[read]()
        assert.equal(response.status, expected)
        if (expected === 200)
          assert.deepEqual(Buffer.from(await response.arrayBuffer()), TINY_PNG_BYTES)
      }
      await checkAccess()
      await applyImageMigration()
      await disk.delete(photo.storageKey)
      await checkAccess()
    })

  test('reapplying the migration counts each publication-only image once per fanzine', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await library()
    const { id, bytes } = await setupLegacyImage(owner)
    const published = await setupLegacyImage(owner)
    assert.equal(await status(owner.publish(published.id)), 200)
    assert.equal(await status(owner.save(undefined, published.id)), 200)
    const shared = await owner.quota()
    assert.equal(shared.usedBytes.raw, bytes)
    await applyImageMigration()
    await applyImageMigration()
    const usage = await owner.quota()
    assert.equal(usage.usedBytes.raw, 2 * bytes)
    assert.isNull(usage.pending)
    assert.equal(usage.projects[id].reclaimable.raw, bytes)
    assert.equal(usage.projects[published.id].reclaimable.raw, bytes)
  })

  test('a reservation acquired during copying keeps the original and the old charge until retry', async ({
    assert,
  }) => {
    const disk = useFakeDisk()
    const owner = await library()
    const { id, hash, bytes, storageKey } = await setupLegacyImage(owner)
    await setupLegacyImage(owner)
    const copy = disk.copy.bind(disk)
    disk.copy = async (...args) => {
      disk.copy = copy
      await copy(...args)
      assert.equal(await status(owner.upload('png', undefined, id)), 200)
    }
    const interrupted = await ace.create(MigrateZineImages, ['--apply'])
    await interrupted.exec()
    interrupted.assertFailed()
    interrupted.assertLogMatches(/pending/i)
    const unchanged = await owner.quota()
    assert.equal(unchanged.usedBytes.raw, bytes)
    disk.assertExists(storageKey)
    assert.equal(await status(owner.save(hash, id)), 200)
    await applyImageMigration()
    const migrated = await owner.quota()
    assert.equal(migrated.usedBytes.raw, 2 * bytes)
  })

  test('retirement waits for existing signed image links to expire', async () => {
    const disk = useFakeDisk()
    const { first } = await setupMigratedPair()
    const early = await ace.create(MigrateZineImages, ['--retire'])
    await early.exec()
    early.assertSucceeded()
    early.assertLogMatches(/"retired":0/)
    disk.assertExists(first.storageKey)
  })

  test('one retirement run processes originals beyond the first full batch', async () => {
    useFakeDisk()
    await setupMigratedLibraryAcrossBatches()
    const retire = await ace.create(MigrateZineImages, ['--retire'])
    await retire.exec()
    retire.assertSucceeded()
    retire.assertLogMatches(/"retired":101,/)
  })

  test('retirement resumes after the last verified batch when a later copy is corrupt', async () => {
    const disk = useFakeDisk()
    const { owner, first, last, photo } = await setupMigratedLibraryAcrossBatches()
    const key = await owner.imageKey(last.id, last.hash)
    await disk.put(key, Buffer.alloc(photo.length))

    const interrupted = await ace.create(MigrateZineImages, ['--retire'])
    await interrupted.exec()
    interrupted.assertFailed()
    interrupted.assertLogMatches(/verification failed/)
    interrupted.assertLogMatches(/"retired":100,/)
    const prune = await ace.create(PruneZineAssets, [])
    await prune.exec()
    prune.assertSucceeded()
    disk.assertMissing(first.storageKey)
    disk.assertExists(last.storageKey)

    await disk.put(key, photo)
    const retry = await ace.create(MigrateZineImages, ['--retire'])
    await retry.exec()
    retry.assertSucceeded()
    retry.assertLogMatches(/"retired":1,/)
  })

  test('a corrupt live copy blocks retirement of the original', async () => {
    const disk = useFakeDisk()
    const {
      owner,
      first: { hash, bytes, storageKey },
      second,
    } = await setupMigratedPair()
    timeTravel('25h')
    const key = await owner.imageKey(second.id, hash)
    await disk.put(key, Buffer.alloc(bytes))
    const blocked = await ace.create(MigrateZineImages, ['--retire'])
    await blocked.exec()
    blocked.assertFailed()
    blocked.assertLogMatches(/verification failed/)
    const cleanup = await ace.create(PruneZineAssets, [])
    await cleanup.exec()
    disk.assertExists(storageKey)
  })

  test('deleting a migrated fanzine after retirement leaves the other copy readable', async ({
    assert,
  }) => {
    const disk = useFakeDisk()
    const {
      owner,
      first: { id, hash, bytes, storageKey },
      second: other,
    } = await setupMigratedPair()
    timeTravel('25h')
    const retire = await ace.create(MigrateZineImages, ['--retire'])
    await retire.exec()
    retire.assertSucceeded()
    retire.assertLogMatches(/"retired":1/)
    const prune = await ace.create(PruneZineAssets, [])
    await prune.exec()
    prune.assertSucceeded()
    disk.assertMissing(storageKey)
    assert.equal(await status(owner.destroy(id)), 302)
    timeTravel('25h')
    const pruneDeleted = await ace.create(PruneZineAssets, [])
    await pruneDeleted.exec()
    pruneDeleted.assertSucceeded()
    const image = await owner.readImage(other.id, hash)
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), TINY_PNG_BYTES)
    const remaining = await owner.quota()
    assert.equal(remaining.usedBytes.raw, bytes)
  })

  test('retires an unplaced legacy asset without leaving a permanent pending charge', async ({
    assert,
  }) => {
    const disk = useFakeDisk()
    const owner = await library()
    const { id, hash, storageKey, bytes } = await setupLegacyImage(owner)
    // flow-allow flow-design-tests: only older drafts could retain unused image records.
    const draft = await owner.user.related('zines').query().where('id', id).firstOrFail()
    draft.document = { ...createSampleZineDocument(), assets: draft.document.assets }
    await draft.save()
    const apply = await applyImageMigration()
    apply.assertLogMatches(new RegExp(`"currentBytes":${bytes},"projectedBytes":0,`))
    const usage = await owner.quota()
    assert.equal(usage.usedBytes.raw, 0)
    assert.isNull(usage.pending)
    assert.equal(await status(owner.readImage(id, hash)), 404)
    timeTravel('25h')
    const retire = await ace.create(MigrateZineImages, ['--retire'])
    await retire.exec()
    retire.assertSucceeded()
    const cleanup = await ace.create(PruneZineAssets, [])
    await cleanup.exec()
    cleanup.assertSucceeded()
    disk.assertMissing(storageKey)
  })

  test('reusing a removed photo after retirement still reserves and charges the switched file', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await library()
    const { id, hash, bytes } = await setupSwitchedImage(owner)
    assert.equal(await status(owner.save(undefined, id)), 200)
    timeTravel('25h')
    const premature = await ace.create(MigrateZineImages, ['--retire'])
    await premature.exec()
    premature.assertFailed()
    await applyImageMigration()
    const retire = await ace.create(MigrateZineImages, ['--retire'])
    await retire.exec()
    retire.assertSucceeded()
    retire.assertLogMatches(/"retired":1/)
    assert.equal(await status(owner.upload('png', undefined, id)), 200)
    const pending = await owner.quota()
    assert.equal(pending.pending?.raw, bytes)
    assert.equal(await status(owner.save(hash, id, 2)), 200)
    const saved = await owner.quota()
    assert.equal(saved.usedBytes.raw, bytes)
    assert.equal(saved.projects[id].usedBytes.raw, bytes)
    assert.isNull(saved.pending)
  })

  test('text edits after an over-limit {$self} preserve the public reader')
    .with(['migration', 'downgrade'])
    .run(async ({ assert }, scenario) => {
      useFakeDisk()
      const { owner, id, hash, reader, photo } = await setupOverLimitLibrary({ scenario })
      const form = new FormData()
      form.set('expectedVersion', '1')
      form.set(
        'document',
        JSON.stringify(
          createSampleZineDocument({ assetSha256: hash, coverText: 'Private revisions' })
        )
      )
      assert.equal(
        await status(owner.request(urlFor.patch('zines.update', { id }).url, 'PATCH', form)),
        200
      )
      const response = await fetch(reader)
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), photo)
    })

  test('an over-limit {$self} blocks increases until space is freed')
    .with(['migration', 'downgrade'])
    .run(async ({ assert }, scenario) => {
      useFakeDisk()
      const { owner, id, sibling, reader, photo } = await setupOverLimitLibrary({ scenario })
      const overLimit = await owner.quota()
      assert.equal(overLimit.usedBytes.raw, 51 * 1024 * 1024)
      const upload = () => owner.upload('jpeg', undefined, id)
      const blocked = await upload()
      assert.equal(blocked.status, 422)
      assert.include(await blocked.json(), { quota: 'images' })
      const beforeRetry = await fetch(reader)
      assert.deepEqual(Buffer.from(await beforeRetry.arrayBuffer()), photo)
      assert.equal(await status(owner.save(undefined, sibling.id)), 200)
      const afterRemoval = await owner.quota()
      assert.equal(afterRemoval.usedBytes.raw, 49 * 1024 * 1024)
      const retry = await upload()
      assert.equal(retry.status, 200)
      const { data: image } = (await retry.json()) as { data: Data.ZineAsset }
      assert.equal(await status(owner.save(image.sha256, id, 1)), 200)
      const afterRetry = await fetch(reader)
      assert.deepEqual(Buffer.from(await afterRetry.arrayBuffer()), photo)
    })

  test('a corrupt second copy cannot switch the first fanzine or change its charge', async ({
    assert,
  }) => {
    const disk = useFakeDisk()
    const owner = await library()
    const { id, hash, storageKey, bytes } = await setupLegacyImage(owner)
    const second = await setupLegacyImage(owner)
    const copy = disk.copy.bind(disk)
    let first = true
    disk.copy = async (from, to, ...options) => {
      await copy(from, to, ...options)
      if (!first) await disk.put(to, Buffer.alloc(bytes))
      first = false
    }
    const interrupted = await ace.create(MigrateZineImages, ['--apply'])
    await interrupted.exec()
    interrupted.assertFailed()
    interrupted.assertLogMatches(/verification failed/)
    const unchanged = await owner.quota()
    assert.equal(unchanged.usedBytes.raw, bytes)
    for (const draft of [id, second.id]) {
      const image = await owner.readImage(draft, hash)
      assert.deepEqual(Buffer.from(await image.arrayBuffer()), TINY_PNG_BYTES)
    }
    disk.copy = copy
    timeTravel('25h')
    const cleanup = await ace.create(PruneZineAssets, ['--json'])
    await cleanup.exec()
    cleanup.assertSucceeded()
    cleanup.assertLogMatches(/"deletedCount":2,/)
    await applyImageMigration()
    disk.assertExists(storageKey)
    const migrated = await owner.quota()
    assert.equal(migrated.usedBytes.raw, 2 * bytes)
  })

  test('recovers an unfinished legacy copy without falling back for switched files', async ({
    assert,
  }) => {
    const disk = useFakeDisk()
    const owner = await library()
    const { id, hash, storageKey, bytes } = await setupLegacyImage(owner)
    const switched = await setupSwitchedImage(owner)
    // flow-allow flow-design-tests: a previous deployment could stage a key before copying its bytes.
    await db.table('zine_asset_files').insert({
      user_id: owner.user.id,
      zine_id: id,
      sha256: hash,
      storage_key: 'unfinished.png',
      created_at: DateTime.now().toSQL(),
    })
    await applyImageMigration()
    await disk.delete(storageKey)
    const usage = await owner.quota()
    assert.equal(usage.usedBytes.raw, 2 * bytes)
    for (const draft of [id, switched.id]) {
      const image = await owner.readImage(draft, hash)
      assert.deepEqual(Buffer.from(await image.arrayBuffer()), TINY_PNG_BYTES)
    }
  })

  test('a {problem} switched photo stops cutover even with an intact original')
    .with([{ problem: 'missing' }, { problem: 'corrupt' }])
    .run(async ({ assert }, { problem }) => {
      const disk = useFakeDisk()
      const owner = await library()
      const { id, hash, bytes } = await setupSwitchedImage(owner)
      const shared = await setupLegacyImage(owner)
      if (problem === 'missing') await disk.delete('switched.png')
      else await disk.put('switched.png', Buffer.alloc(bytes))
      const apply = await ace.create(MigrateZineImages, ['--apply'])
      await apply.exec()
      apply.assertFailed()
      apply.assertLogMatches(new RegExp(`Missing owned image for fanzine ${id}`))
      const image = await owner.readImage(shared.id, hash)
      assert.deepEqual(Buffer.from(await image.arrayBuffer()), TINY_PNG_BYTES)
      const quota = await owner.quota()
      assert.equal(quota.usedBytes.raw, bytes)
    })

  test('a changed draft stops {stage} until the image set is checked again')
    .with([{ stage: 'cutover' }, { stage: 'retirement' }])
    .run(async ({ assert }, { stage }) => {
      const disk = useFakeDisk()
      const owner = await library()
      const { id, hash, storageKey, bytes } = await setupLegacyImage(owner)
      const other = await setupLegacyImage(owner)
      if (stage === 'retirement') {
        await applyImageMigration()
        timeTravel('25h')
      }
      const read = disk.getBytes.bind(disk)
      disk.getBytes = async (...args) => {
        disk.getBytes = read
        const photo = await read(...args)
        assert.equal(await status(owner.save(undefined, id)), 200)
        return photo
      }
      const flag = stage === 'cutover' ? '--apply' : '--retire'
      const interrupted = await ace.create(MigrateZineImages, [flag])
      await interrupted.exec()
      interrupted.assertFailed()
      interrupted.assertLogMatches(/Library changed/)
      const cleanup = await ace.create(PruneZineAssets, [])
      await cleanup.exec()
      cleanup.assertSucceeded()
      disk.assertExists(storageKey)
      const retry = await ace.create(MigrateZineImages, [flag])
      await retry.exec()
      retry.assertSucceeded()
      const remaining = await owner.quota()
      assert.equal(remaining.usedBytes.raw, bytes)
      assert.equal(await status(owner.readImage(id, hash)), 404)
      assert.equal(await status(owner.readImage(other.id, hash)), 200)
    })

  test('retirement can finish while an unrelated fanzine is edited', async ({ assert }) => {
    const disk = useFakeDisk()
    const { owner } = await setupMigratedPair()
    const other = await owner.createImageDraft(createSolidPngBytes(9, 8, 7))
    timeTravel('25h')
    const read = disk.getBytes.bind(disk)
    disk.getBytes = async (...args) => {
      disk.getBytes = read
      const photo = await read(...args)
      assert.equal(await status(owner.save(undefined, other.id)), 200)
      return photo
    }

    const retire = await ace.create(MigrateZineImages, ['--retire'])
    await retire.exec()
    retire.assertSucceeded()
    retire.assertLogMatches(/"retired":1,/)
  })

  test('retirement stops when {change} during verification')
    .with([
      { change: 'a new copy is created', action: 'duplicate', expected: 302 },
      { change: 'the draft is saved with the same image', action: 'save', expected: 200 },
      { change: 'the publication changes', action: 'publish', expected: 200 },
    ] as const)
    .run(async ({ assert }, { action, expected }) => {
      const disk = useFakeDisk()
      const { owner, first } = await setupMigratedPair()
      timeTravel('25h')
      const read = disk.getBytes.bind(disk)
      disk.getBytes = async (...args) => {
        disk.getBytes = read
        const photo = await read(...args)
        const request =
          action === 'save' ? owner.save(first.hash, first.id) : owner[action](first.id)
        assert.equal(await status(request), expected)
        return photo
      }

      const retire = await ace.create(MigrateZineImages, ['--retire'])
      await retire.exec()
      retire.assertFailed()
      retire.assertLogMatches(/Library changed/)
      retire.assertLogMatches(/"retired":0,/)
    })

  test('a staged image that expires before attachment leaves the shared original live', async ({
    assert,
  }) => {
    const disk = useFakeDisk()
    const { owner, id, hash, storageKey } = await setupLegacyImage(await library())
    const read = disk.getBytes.bind(disk)
    disk.getBytes = async (...args) => {
      disk.getBytes = read
      const photo = await read(...args)
      timeTravel('25h')
      const cleanup = await ace.create(PruneZineAssets, [])
      await cleanup.exec()
      cleanup.assertSucceeded()
      return photo
    }
    const interrupted = await ace.create(MigrateZineImages, ['--apply'])
    await interrupted.exec()
    interrupted.assertFailed()
    interrupted.assertLogMatches(/expired/)
    disk.assertExists(storageKey)
    const image = await owner.readImage(id, hash)
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), TINY_PNG_BYTES)
  })

  test('a missing account never broadens a targeted migration', async ({ assert }) => {
    useFakeDisk()
    const owner = await library()
    const { bytes } = await setupLegacyImage(owner)
    await setupLegacyImage(owner)
    const absent = await ace.create(MigrateZineImages, ['--apply', '--user-id=789'])
    await absent.exec()
    absent.assertFailed()
    absent.assertLogMatches(/Account not found/)
    const unchanged = await owner.quota()
    assert.equal(unchanged.usedBytes.raw, bytes)
  })

  test('a failure in one library leaves the next account eligible for migration', async ({
    assert,
  }) => {
    const disk = useFakeDisk()
    const first = await library()
    const missing = await setupLegacyImage(first)
    await disk.delete(missing.storageKey)
    const other = await library('next@example.com')
    const { bytes } = await setupLegacyImage(other)
    await setupLegacyImage(other)
    const scoped = await ace.create(MigrateZineImages, ['--apply', `--user-id=${first.user.id}`])
    await scoped.exec()
    scoped.assertFailed()
    const unchanged = await other.quota()
    assert.equal(unchanged.usedBytes.raw, bytes)
    const all = await ace.create(MigrateZineImages, ['--apply'])
    await all.exec()
    all.assertFailed()
    all.assertLogMatches(/"failed":1/)
    const migrated = await other.quota()
    assert.equal(migrated.usedBytes.raw, 2 * bytes)
  })

  test('an expired legacy upload can retire while a newer fanzine owns matching bytes', async ({
    assert,
  }) => {
    const disk = useFakeDisk()
    const owner = await library()
    const { id, hash, bytes } = await owner.createImageDraft()
    // flow-allow flow-design-tests: a legacy upload could remain charged without a reservation or saved placement.
    const original = 'old-pending.png'
    await owner.user
      .related('zineAssets')
      .query()
      .where('sha256', hash)
      .update({ storageKey: original, releasedAt: null })
    await disk.put(original, TINY_PNG_BYTES)
    const pending = await owner.quota()
    assert.equal(pending.pending?.raw, bytes)
    timeTravel('25h')
    const retire = await ace.create(MigrateZineImages, ['--retire'])
    await retire.exec()
    retire.assertSucceeded()
    const prune = await ace.create(PruneZineAssets, [])
    await prune.exec()
    prune.assertSucceeded()
    disk.assertMissing(original)
    const usage = await owner.quota()
    assert.isNull(usage.pending)
    assert.equal(usage.usedBytes.raw, bytes)
    const image = await owner.readImage(id, hash)
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), TINY_PNG_BYTES)
  })
})
