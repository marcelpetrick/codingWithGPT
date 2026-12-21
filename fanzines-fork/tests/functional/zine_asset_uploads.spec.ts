import { Worker } from 'node:worker_threads'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import limiter from '@adonisjs/limiter/services/main'
import ZineAsset from '#models/zine_asset'
import env from '#start/env'
import { FREE_MAX_ASSET_BYTES_PER_USER as limit } from '#values/zine_limits'
import { useFakeDisk } from '#tests/helpers/drive'
import { seedAssetsSummingToBytes } from '#tests/helpers/entitlement_fixtures'
import { useFakePostHog } from '#tests/helpers/fake_posthog'
import { library } from '#tests/helpers/image_quota'
import { createSolidPngBytes, TINY_PNG_BYTES } from '#tests/helpers/zine_fixtures'
import type { Data } from '../../.adonisjs/client/data.js'

const SQLITE_CONTENTION_WORKER = `
  const { parentPort, workerData } = require('node:worker_threads')
  const Database = require('better-sqlite3')
  const db = new Database(workerData.dbPath)
  db.pragma('busy_timeout = 5000')
  db.pragma('journal_mode = WAL')
  db.pragma('synchronous = NORMAL')

  const stopFlag = new Int32Array(workerData.stopBuffer)
  parentPort.postMessage('ready')

  let writes = 0
  while (Atomics.load(stopFlag, 0) === 0) {
    try {
      db.exec('BEGIN IMMEDIATE')
      db.prepare('DELETE FROM zine_asset_reservations WHERE 1 = 0').run()
      const holdUntil = Date.now() + 5
      while (Date.now() < holdUntil) {}
      db.exec('COMMIT')
      writes++
    } catch (error) {
      if (db.inTransaction) db.exec('ROLLBACK')
      if (!String(error.code).startsWith('SQLITE_BUSY')) {
        db.close()
        throw error
      }
    }
    Atomics.wait(stopFlag, 0, 0, 5)
  }
  db.close()
  parentPort.postMessage({ writes })
`

test.group('Zine asset upload concurrency and throttling', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => () => limiter.clear(['memory']))

  test('uploads distinct images concurrently without SQLITE_BUSY', async ({ assert }) => {
    useFakeDisk()
    const owner = await library()
    const images = Array.from({ length: 12 }, (_, i) => createSolidPngBytes(i * 17, i * 11, i * 7))

    const responses = await Promise.all(
      images.map((bytes, i) => owner.uploadBytes(bytes, `img-${i}.png`))
    )

    const payloads: Data.ZineAsset[] = []
    for (const response of responses) {
      assert.equal(response.status, 200)
      const { data } = (await response.json()) as { data: Data.ZineAsset }
      payloads.push(data)
    }

    const hashes = new Set(payloads.map((item) => item.sha256))
    assert.equal(hashes.size, images.length)

    const totalBytes = images.reduce((sum, img) => sum + img.byteLength, 0)
    const quota = await owner.quota()
    assert.equal(quota.usedBytes.raw, totalBytes)
  })

  test('serializes concurrent distinct uploads under cross-connection SQLite write contention', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await library()
    const stopBuffer = new SharedArrayBuffer(4)
    const stopFlag = new Int32Array(stopBuffer)

    const worker = new Worker(SQLITE_CONTENTION_WORKER, {
      eval: true,
      workerData: { dbPath: env.get('DB_DATABASE'), stopBuffer },
    })

    const ready = Promise.withResolvers<void>()
    const finished = Promise.withResolvers<{ writes: number }>()
    // Prevent unhandled rejection if the test fails before awaiting finished.promise.
    finished.promise.catch(() => {})
    const failWorker = (error: Error) => {
      ready.reject(error)
      finished.reject(error)
    }

    worker.on('message', (message: 'ready' | { writes: number }) => {
      if (message === 'ready') {
        ready.resolve()
        return
      }
      finished.resolve(message)
    })
    worker.on('error', failWorker)
    worker.on('exit', (code) => {
      failWorker(new Error(`SQLite contention worker exited unexpectedly with code ${code}`))
    })

    try {
      await ready.promise

      const images = Array.from({ length: 8 }, (_, i) =>
        createSolidPngBytes(200 - i * 20, i * 25, 40 + i * 10)
      )
      const responses = await Promise.all(
        images.map((bytes, i) => owner.uploadBytes(bytes, `contended-${i}.png`))
      )

      const hashes = new Set<string>()
      for (const response of responses) {
        assert.equal(response.status, 200)
        const { data } = (await response.json()) as { data: Data.ZineAsset }
        hashes.add(data.sha256)
      }
      assert.equal(hashes.size, images.length)

      Atomics.store(stopFlag, 0, 1)
      Atomics.notify(stopFlag, 0)
      const result = await finished.promise
      assert.isAbove(result.writes, 0)
    } finally {
      Atomics.store(stopFlag, 0, 1)
      Atomics.notify(stopFlag, 0)
      await worker.terminate()
    }
  })

  test('deduplicates concurrent identical-hash uploads into one asset row', async ({ assert }) => {
    useFakeDisk()
    const analytics = useFakePostHog()
    const owner = await library()

    const responses = await Promise.all(
      Array.from({ length: 8 }, (_, i) => owner.uploadBytes(TINY_PNG_BYTES, `dup-${i}.png`))
    )

    const assets: Data.ZineAsset[] = []
    for (const response of responses) {
      assert.equal(response.status, 200)
      const { data } = (await response.json()) as { data: Data.ZineAsset }
      assets.push(data)
    }

    const ids = new Set(assets.map((item) => item.id))
    assert.equal(ids.size, 1)

    const usage = await owner.quota()
    assert.equal(usage.pending?.raw, TINY_PNG_BYTES.length)
    assert.lengthOf(
      analytics.events.filter((event) => event.event === 'zine_cloud_asset_uploaded'),
      1
    )
  })

  test('enforces storage quota atomically across concurrent distinct uploads', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await library()
    const images = Array.from({ length: 6 }, (_, i) => createSolidPngBytes(10 + i * 30, 80, 160))
    const imageBytes = images[0].byteLength
    await seedAssetsSummingToBytes(owner.user, limit - imageBytes * 2)

    const responses = await Promise.all(
      images.map((bytes, i) => owner.uploadBytes(bytes, `quota-${i}.png`))
    )

    const statuses = responses.map((response) => response.status)
    assert.lengthOf(
      statuses.filter((code) => code === 200),
      2
    )
    assert.lengthOf(
      statuses.filter((code) => code === 422),
      4
    )

    const usedBytes = await ZineAsset.totalBytesForUser(owner.user.id)
    assert.equal(usedBytes, limit)
  })

  test('allows 120 authenticated uploads per minute and throttles the 121st with HTTP 429', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await library()

    for (let batch = 0; batch < 12; batch++) {
      const responses = await Promise.all(
        Array.from({ length: 10 }, () => owner.uploadBytes(TINY_PNG_BYTES, 'burst.png'))
      )
      for (const response of responses) {
        assert.equal(response.status, 200)
      }
    }

    const throttled = await owner.uploadBytes(TINY_PNG_BYTES, 'over-limit.png')
    assert.equal(throttled.status, 429)
  })
})
