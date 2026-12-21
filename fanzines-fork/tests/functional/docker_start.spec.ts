import { spawnSync } from 'node:child_process'
import { mkdtempDisposable, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import app from '@adonisjs/core/services/app'
import { test } from '@japa/runner'

test('container startup rejects {state} SQLite files with REQUIRE_EXISTING_DB={flag}')
  .with([
    { state: 'missing', flag: 'true' },
    { state: 'empty', flag: 'true' },
    { state: 'missing', flag: '1' },
    { state: 'missing', flag: undefined },
    { state: 'missing', flag: 'ture' },
  ])
  .run(async ({ assert }, { state, flag }) => {
    await using directory = await mkdtempDisposable(join(tmpdir(), 'fanzines-start-'))
    const database = join(directory.path, 'db.sqlite3')
    if (state === 'empty') await writeFile(database, '')

    const result = spawnSync('sh', [app.makePath('scripts/docker-start.sh')], {
      cwd: directory.path,
      env: { DB_DATABASE: database, REQUIRE_EXISTING_DB: flag },
      encoding: 'utf8',
    })

    assert.equal(result.status, 1)
    assert.include(result.stderr, 'Existing SQLite database missing or empty')
  })

test('rolling startup leaves the first cloud-font index build to the maintenance window', async ({
  assert,
}) => {
  await using directory = await mkdtempDisposable(join(tmpdir(), 'fanzines-start-'))
  const database = join(directory.path, 'db.sqlite3')
  const previous = new DatabaseSync(database)
  previous.exec(`
    CREATE TABLE adonis_schema (name TEXT);
    CREATE TABLE zines (id INTEGER PRIMARY KEY, user_id INTEGER);
    INSERT INTO zines VALUES (1, 1);
  `)
  previous.close()

  const result = spawnSync('sh', [app.makePath('scripts/docker-start.sh')], {
    cwd: directory.path,
    env: { PATH: process.env.PATH, DB_DATABASE: database, REQUIRE_EXISTING_DB: 'true' },
    encoding: 'utf8',
  })

  assert.equal(result.status, 1)
  assert.include(result.stderr, 'Pause writes')
  assert.include(result.stderr, 'node ace.js migration:run --force')
})
