import { test } from '@japa/runner'
import ace from '@adonisjs/core/services/ace'
import testUtils from '@adonisjs/core/services/test_utils'
import BackfillZinePreviewSizes from '#commands/backfill_zine_preview_sizes'
import { useFakeDisk } from '#tests/helpers/drive'
import { setupPublishedZine, TINY_PNG_BYTES } from '#tests/helpers/zine_fixtures'

test.group('Measure legacy fanzine previews', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => {
    ace.ui.switchMode('raw')
    return () => ace.ui.switchMode('normal')
  })

  test('reports missing size metadata without writing by default', async ({ assert }) => {
    const disk = useFakeDisk()
    const { zine } = await setupPublishedZine()
    await disk.put('draft.png', TINY_PNG_BYTES)
    await zine.merge({ coverKey: 'draft.png' }).save()

    const command = await ace.create(BackfillZinePreviewSizes, [])
    await command.exec()
    command.assertSucceeded()
    command.assertLogMatches(
      new RegExp(`"measured":1,"bytes":${TINY_PNG_BYTES.length},"updated":0`)
    )
    await zine.refresh()
    assert.isNull(zine.coverBytes)
  })

  test('fills all three preview sizes once without changing the saved versions', async ({
    assert,
  }) => {
    const disk = useFakeDisk()
    const { zine, publication } = await setupPublishedZine()
    await disk.put('draft.png', TINY_PNG_BYTES)
    await disk.put('cover.png', Buffer.alloc(2832))
    await disk.put('social.png', Buffer.alloc(60952))
    await zine.merge({ coverKey: 'draft.png' }).save()
    await publication.merge({ coverKey: 'cover.png', ogImageKey: 'social.png' }).save()
    await publication.refresh()
    const version = zine.version
    const revision = publication.revision

    const command = await ace.create(BackfillZinePreviewSizes, ['--apply'])
    await command.exec()
    command.assertSucceeded()
    command.assertLogMatches(/"updated":3/)
    await zine.refresh()
    await publication.refresh()
    assert.equal(zine.coverBytes, TINY_PNG_BYTES.length)
    assert.equal(publication.coverBytes, 2832)
    assert.equal(publication.ogImageBytes, 60952)
    assert.equal(zine.version, version)
    assert.equal(publication.revision, revision)

    const retry = await ace.create(BackfillZinePreviewSizes, ['--apply'])
    await retry.exec()
    retry.assertSucceeded()
    retry.assertLogMatches(/"measured":0,"bytes":0,"updated":0/)
  })

  test('leaves an unreadable preview unknown and continues with the remaining keys', async ({
    assert,
  }) => {
    const disk = useFakeDisk()
    const { zine, publication } = await setupPublishedZine()
    await zine.merge({ coverKey: 'missing.png' }).save()
    await disk.put('cover.png', TINY_PNG_BYTES)
    await publication.merge({ coverKey: 'cover.png' }).save()

    const command = await ace.create(BackfillZinePreviewSizes, ['--apply'])
    await command.exec()
    command.assertExitCode(1)
    command.assertLogMatches(/missing\.png/)
    command.assertLogMatches(/"failed":1/)
    await zine.refresh()
    await publication.refresh()
    assert.isNull(zine.coverBytes)
    assert.equal(publication.coverBytes, TINY_PNG_BYTES.length)
  })

  test('skips a cover replaced while Drive reads its size', async ({ assert }) => {
    const disk = useFakeDisk()
    const { zine } = await setupPublishedZine()
    await disk.put('old.png', TINY_PNG_BYTES)
    await zine.merge({ coverKey: 'old.png' }).save()
    const metadata = disk.getMetaData.bind(disk)
    disk.getMetaData = async (key) => {
      const result = await metadata(key)
      await zine.merge({ coverKey: 'replacement.png' }).save()
      return result
    }

    const command = await ace.create(BackfillZinePreviewSizes, ['--apply'])
    await command.exec()
    command.assertSucceeded()
    command.assertLogMatches(/"updated":0,"changed":1/)
    await zine.refresh()
    assert.isNull(zine.coverBytes)
  })
})
