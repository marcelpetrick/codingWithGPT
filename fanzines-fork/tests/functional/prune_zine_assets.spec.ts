import { DateTime } from 'luxon'
import database from '@adonisjs/lucid/services/db'
import { test, timeTravel } from '@japa/runner'
import ace from '@adonisjs/core/services/ace'
import testUtils from '@adonisjs/core/services/test_utils'
import drive from '@adonisjs/drive/services/main'
import PruneZineAssets from '#commands/prune_zine_assets'
import { UserFactory } from '#database/factories/user_factory'
import Zine from '#models/zine'
import ZineAsset from '#models/zine_asset'
import ZinePublication from '#models/zine_publication'
import { ZinePublicationStatus } from '#values/zine_publication_status'
import { ZineVisibility } from '#values/zine_visibility'
import { TINY_PNG_BYTES, createSampleZineDocument } from '#tests/helpers/zine_fixtures'
import { interruptFontUpload, regular } from '#tests/helpers/my_fonts'
import { setupOwnedFileBatch } from '#tests/helpers/r2_images'

test.group('Command zines:prune-assets', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => {
    ace.ui.switchMode('raw')
    return () => ace.ui.switchMode('normal')
  })

  test('a {mode} reports the count and bytes of an expired font upload')
    .with([
      { mode: 'dry run', dryRun: true },
      { mode: 'cleanup', dryRun: false },
    ])
    .run(async (_, { dryRun }) => {
      await interruptFontUpload()
      timeTravel('48h')
      const command = await ace.create(
        PruneZineAssets,
        dryRun ? ['--dry-run', '--json'] : ['--json']
      )
      await command.exec()
      command.assertSucceeded()
      command.assertLog(
        JSON.stringify({
          dryRun,
          graceHours: 24,
          orphanCount: 1,
          deletedCount: dryRun ? 0 : 1,
          reclaimedBytes: regular.length,
          failedCount: 0,
        })
      )
    })

  test('pruning {outcome} after the initial deletion fails')
    .with([
      { outcome: 'keeps a recent font upload', age: '1h', expired: false },
      { outcome: 'retries deletion of an expired font upload', age: '48h', expired: true },
    ] as const)
    .run(async (_, { age, expired }) => {
      const { fake, key } = await interruptFontUpload()
      fake.assertExists(key)
      timeTravel(age)
      const command = await ace.create(PruneZineAssets, ['--json'])
      await command.exec()
      command.assertSucceeded()
      if (expired) fake.assertMissing(key)
      else fake.assertExists(key)
    })

  test('prunes interrupted font uploads beyond the first batch', async () => {
    using disk = drive.fake('fs')
    const user = await UserFactory.create()
    const expired = DateTime.now().minus({ hours: 48 }).toSQL()
    const uploads = Array.from({ length: 101 }, (_, index) => ({
      storage_key: `fonts/${user.id}/${index}.ttf`,
      bytes: 3,
      created_at: expired,
    }))
    // flow-allow flow-design-tests: simulate a process exit after the Drive write, before enrollment.
    await database.table('pending_font_uploads').multiInsert(uploads)
    for (const upload of uploads) await disk.put(upload.storage_key, Buffer.from('abc'))

    const command = await ace.create(PruneZineAssets, ['--json'])
    await command.exec()
    command.assertSucceeded()
    command.assertLog(
      JSON.stringify({
        dryRun: false,
        graceHours: 24,
        orphanCount: 101,
        deletedCount: 101,
        reclaimedBytes: 303,
        failedCount: 0,
      })
    )
    for (const upload of uploads) disk.assertMissing(upload.storage_key)
  })

  test('a {mode} finds an orphan after a full batch of referenced copies')
    .with([
      { mode: 'dry run', dryRun: true },
      { mode: 'cleanup', dryRun: false },
    ])
    .run(async ({ assert }, { dryRun }) => {
      using disk = drive.fake('fs')
      const { orphanKey, owner, hash, id } = await setupOwnedFileBatch()
      const command = await ace.create(
        PruneZineAssets,
        dryRun ? ['--dry-run', '--json'] : ['--json']
      )
      await command.exec()
      command.assertSucceeded()
      command.assertLog(
        JSON.stringify({
          dryRun,
          graceHours: 24,
          orphanCount: 1,
          deletedCount: dryRun ? 0 : 1,
          reclaimedBytes: TINY_PNG_BYTES.length,
          failedCount: 0,
        })
      )
      if (dryRun) {
        disk.assertExists(orphanKey)
        return
      }
      disk.assertMissing(orphanKey)
      const response = await owner.readImage(id, hash)
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), TINY_PNG_BYTES)
    })

  test('prunes only unreferenced assets older than the grace window and emits JSON summaries', async ({
    db,
    cleanup,
  }) => {
    drive.fake('fs')
    cleanup(() => drive.restore('fs'))
    const user = await UserFactory.create()

    const oldTime = DateTime.now().minus({ hours: 48 })
    const recentTime = DateTime.now().minus({ hours: 1 })

    const orphanOld = await ZineAsset.create({
      userId: user.id,
      sha256: '1'.repeat(64),
      storageKey: `zine-assets/${user.id}/${'1'.repeat(64)}.png`,
      mimeType: 'image/png',
      bytes: TINY_PNG_BYTES.byteLength,
      createdAt: oldTime,
    })

    const orphanRecent = await ZineAsset.create({
      userId: user.id,
      sha256: '2'.repeat(64),
      storageKey: `zine-assets/${user.id}/${'2'.repeat(64)}.png`,
      mimeType: 'image/png',
      bytes: TINY_PNG_BYTES.byteLength,
      createdAt: recentTime,
    })

    const usedInDraft = await ZineAsset.create({
      userId: user.id,
      sha256: '3'.repeat(64),
      storageKey: `zine-assets/${user.id}/${'3'.repeat(64)}.png`,
      mimeType: 'image/png',
      bytes: TINY_PNG_BYTES.byteLength,
      createdAt: oldTime,
    })

    const usedInPub = await ZineAsset.create({
      userId: user.id,
      sha256: '4'.repeat(64),
      storageKey: `zine-assets/${user.id}/${'4'.repeat(64)}.png`,
      mimeType: 'image/png',
      bytes: TINY_PNG_BYTES.byteLength,
      createdAt: oldTime,
    })

    for (const asset of [orphanOld, orphanRecent, usedInDraft, usedInPub]) {
      await drive.use().put(asset.storageKey!, TINY_PNG_BYTES)
    }

    const zine = await Zine.create({
      userId: user.id,
      title: 'Keep me',
      format: 'mini-8',
      paperSize: 'a4',
      schemaVersion: 1,
      version: 1,
      document: createSampleZineDocument({ assetSha256: usedInDraft.sha256 }),
      elementCount: 2,
      filledPageCount: 1,
    })

    await ZinePublication.create({
      zineId: zine.id,
      userId: user.id,
      publicId: 'prune-test-pub-id-01',
      status: ZinePublicationStatus.ACTIVE,
      visibility: ZineVisibility.UNLISTED,
      publishedVersion: 1,
      title: 'Published',
      allowDownloadFanzine: false,
      document: createSampleZineDocument({ assetSha256: usedInPub.sha256 }),
      publishedAt: DateTime.now(),
    })

    // Dry-run reports aggregate totals without deleting
    const dryRun = await ace.create(PruneZineAssets, ['--dry-run', '--json'])
    await dryRun.exec()
    dryRun.assertSucceeded()
    dryRun.assertLog(
      JSON.stringify({
        dryRun: true,
        graceHours: 24,
        orphanCount: 1,
        deletedCount: 0,
        reclaimedBytes: TINY_PNG_BYTES.byteLength,
        failedCount: 0,
      })
    )
    await db.assertModelExists(orphanOld)

    // Actual run deletes only orphanOld and emits matching JSON summary
    const command = await ace.create(PruneZineAssets, ['--grace-hours=24', '--json'])
    await command.exec()
    command.assertSucceeded()
    command.assertLog(
      JSON.stringify({
        dryRun: false,
        graceHours: 24,
        orphanCount: 1,
        deletedCount: 1,
        reclaimedBytes: TINY_PNG_BYTES.byteLength,
        failedCount: 0,
      })
    )

    await db.assertModelMissing(orphanOld)
    await db.assertModelExists(orphanRecent)
    await db.assertModelExists(usedInDraft)
    await db.assertModelExists(usedInPub)
  })

  test('reports failed deletions in JSON summary and exits non-zero', async () => {
    using fake = drive.fake('fs')
    const user = await UserFactory.create()

    const orphan = await ZineAsset.create({
      userId: user.id,
      sha256: '5'.repeat(64),
      storageKey: `zine-assets/${user.id}/${'5'.repeat(64)}.png`,
      mimeType: 'image/png',
      bytes: TINY_PNG_BYTES.byteLength,
      createdAt: DateTime.now().minus({ hours: 48 }),
    })
    await drive.use().put(orphan.storageKey!, TINY_PNG_BYTES)

    const disk = drive.use()
    const originalDelete = disk.delete.bind(disk)
    disk.delete = async () => {
      throw new Error('disk write error')
    }

    try {
      const command = await ace.create(PruneZineAssets, ['--grace-hours=24', '--json'])
      await command.exec()
      command.assertFailed()
      command.assertExitCode(1)
      command.assertLog(
        JSON.stringify({
          dryRun: false,
          graceHours: 24,
          orphanCount: 1,
          deletedCount: 0,
          reclaimedBytes: 0,
          failedCount: 1,
        })
      )
    } finally {
      disk.delete = originalDelete
    }

    const retry = await ace.create(PruneZineAssets, ['--json'])
    await retry.exec()
    retry.assertSucceeded()
    retry.assertLog(
      JSON.stringify({
        dryRun: false,
        graceHours: 24,
        orphanCount: 1,
        deletedCount: 1,
        reclaimedBytes: TINY_PNG_BYTES.byteLength,
        failedCount: 0,
      })
    )
    fake.assertMissing(orphan.storageKey!)
  })
})
