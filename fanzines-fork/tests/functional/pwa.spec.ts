import { test } from '@japa/runner'
import env from '#start/env'
import { serveOfflineBuild } from '#tests/helpers/pwa'

const origin = `http://${env.get('HOST')}:${env.get('PORT')}`

test.group('Offline editor updates', (group) => {
  group.setup(() => serveOfflineBuild())

  test('serves {file} without long-lived asset caching')
    .with([{ file: 'offline.json' }, { file: 'offline-messages.js' }])
    .run(async ({ assert }, { file }) => {
      const response = await fetch(`${origin}/assets/${file}`)
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('cache-control'), 'no-store')
    })
})

test.group('Installed editor', () => {
  test('serves the service worker with no-cache headers and root scope', async ({ assert }) => {
    const response = await fetch(origin + '/sw.js')
    assert.equal(response.status, 200)
    assert.include(response.headers.get('content-type') ?? '', 'javascript')
    assert.include(response.headers.get('cache-control') ?? '', 'no-cache')
    assert.equal(response.headers.get('service-worker-allowed'), '/')
  })

  test('registers .fanzine files for the installed editor', async ({ assert }) => {
    const manifestResponse = await fetch(origin + '/manifest.webmanifest')
    assert.equal(manifestResponse.status, 200)
    const manifest = (await manifestResponse.json()) as {
      start_url: string
      file_handlers?: Array<{
        action: string
        accept: Record<string, string[]>
        icons?: Array<{ src: string; sizes: string; type: string }>
      }>
    }

    assert.isArray(manifest.file_handlers)
    assert.lengthOf(manifest.file_handlers!, 1)
    assert.equal(manifest.file_handlers![0].action, '/editor?source=pwa-file')
    assert.deepEqual(manifest.file_handlers![0].accept, {
      'application/vnd.fanzines+zip': ['.fanzine'],
    })
    assert.isArray(manifest.file_handlers![0].icons)
    assert.isAtLeast(manifest.file_handlers![0].icons!.length, 1)
    assert.equal(manifest.start_url, '/editor?source=pwa')
  })
})
