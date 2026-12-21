import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'

test.group('SQLite connection pragmas', () => {
  test('enables WAL, foreign keys, NORMAL synchronous, and busy timeout', async ({ assert }) => {
    const [foreignKeys]: { foreign_keys: number }[] = await db.rawQuery('PRAGMA foreign_keys')
    const [journalMode]: { journal_mode: string }[] = await db.rawQuery('PRAGMA journal_mode')
    const [synchronous]: { synchronous: number }[] = await db.rawQuery('PRAGMA synchronous')
    const [busyTimeout]: { timeout: number }[] = await db.rawQuery('PRAGMA busy_timeout')

    assert.equal(foreignKeys.foreign_keys, 1)
    assert.equal(journalMode.journal_mode.toLowerCase(), 'wal')
    assert.equal(synchronous.synchronous, 1)
    assert.equal(busyTimeout.timeout, 5000)
  })
})
