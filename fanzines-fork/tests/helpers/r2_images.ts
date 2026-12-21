import ImagePayload from '#fanzine/image_payload'
import { once } from 'node:events'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import { createServer } from 'node:http'
import type { Disk } from '@adonisjs/drive'
import drive from '@adonisjs/drive/services/main'
import { library } from '#tests/helpers/image_quota'
import { getActiveTest } from '@japa/runner'
import env from '#start/env'
import {
  createDraftZineForUser,
  createSampleZineDocument,
  TINY_PNG_BYTES,
} from '#tests/helpers/zine_fixtures'
import { seedDraftZinesForUser } from '#tests/helpers/entitlement_fixtures'

// Drive's default disk stays on the test filesystem. Enable only the offline R2 signer.
export function useR2ImageSigning() {
  const previous = env.get('DRIVE_DISK')
  getActiveTest()!.cleanup(() => env.set('DRIVE_DISK', previous))
  env.set('DRIVE_DISK', 'r2')
}

// flow-allow flow-design-tests: existing shared originals predate scoped uploads.
export async function setupLegacyImage(
  owner: Awaited<ReturnType<typeof library>>,
  { photo = TINY_PNG_BYTES }: { photo?: Buffer } = {}
) {
  const hash = ImagePayload.fromBytes(photo).sha256()
  const storageKey = `zine-assets/${owner.user.id}/legacy-${hash}.png`
  const bytes = photo.length
  const asset = await owner.user.related('zineAssets').firstOrCreate(
    { sha256: hash },
    {
      storageKey,
      mimeType: 'image/png',
      bytes,
      naturalWidth: 1,
      naturalHeight: 1,
    }
  )
  // The previous uploader reuses a matching original without writing it again.
  if (asset.$isLocal) await drive.use().put(storageKey, photo)
  if (asset.releasedAt) await asset.merge({ releasedAt: null }).save()
  const draft = await createDraftZineForUser(owner.user, 'Test Zine')
  const document = createSampleZineDocument({ assetSha256: hash })
  document.assets[hash].bytes = bytes
  await draft.merge({ document, elementCount: 2 }).save()
  return { owner, id: draft.id, hash, bytes, storageKey: asset.storageKey! }
}

export async function setupSwitchedImage(owner: Awaited<ReturnType<typeof library>>) {
  const { id, hash, bytes } = await setupLegacyImage(owner)
  // flow-allow flow-design-tests: seed an ownership switch from before the independent charging migration.
  await db.table('zine_asset_files').insert({
    user_id: owner.user.id,
    zine_id: id,
    sha256: hash,
    storage_key: 'switched.png',
    created_at: DateTime.now().toSQL(),
  })
  await drive.use().put('switched.png', TINY_PNG_BYTES)
  await owner.user
    .related('zines')
    .query()
    .where('id', id)
    .update({ ownedImagesAt: DateTime.now().toSQL() })
  return { id, hash, bytes }
}

export async function setupImageDraft(disk: ReturnType<typeof drive.fake>) {
  const shared = await setupLegacyImage(await library())
  disk.assertExists(shared.storageKey)
  return shared
}

export async function setupOwnedImage(owner: Awaited<ReturnType<typeof library>>) {
  const { id, hash, bytes } = await owner.createImageDraft()
  return { id, hash, bytes, storageKey: await owner.imageKey(id, hash) }
}

// flow-allow flow-design-tests: seed a migrated library spanning the cleanup batch boundary.
export async function setupOwnedFileBatch() {
  const owner = await library()
  const { id, hash } = await setupLegacyImage(owner)
  const zines = owner.user.related('zines')
  const draft = await zines.query().where('id', id).firstOrFail()
  await seedDraftZinesForUser(owner.user, 99)
  const old = DateTime.now().minus({ hours: 48 }).toSQL()
  await zines.query().update({ document: JSON.stringify(draft.document), ownedImagesAt: old })
  const drafts = await zines.query().select('id')
  const files = drafts.map((zine) => ({
    user_id: owner.user.id,
    zine_id: zine.id,
    sha256: hash,
    storage_key: `zine-assets/${owner.user.id}/owned-${zine.id}.png`,
    created_at: old,
  }))
  const orphanKey = `zine-assets/${owner.user.id}/orphan.png`
  await db
    .table('zine_asset_files')
    .multiInsert([...files, { ...files[0], zine_id: null, storage_key: orphanKey }])
  await drive.use().put(orphanKey, TINY_PNG_BYTES)
  await drive.use().put(`zine-assets/${owner.user.id}/owned-${id}.png`, TINY_PNG_BYTES)
  return { owner, hash, id, orphanKey }
}

// A separate origin exercises browser CORS, including redirects after expiration.
export async function serveTestImage(disk: Disk, key: string, expireFirst = false) {
  useR2ImageSigning()
  const grants = new Map<string, boolean>()
  const reads: { status: number; traced: boolean }[] = []
  const server = createServer((request, response) => {
    response.setHeader('Cache-Control', 'private, no-store')
    const status = grants.get(request.url ?? '') ? 200 : 403
    reads.push({ status, traced: 'x-posthog-session-id' in request.headers })
    if (status === 403) return response.writeHead(status).end()
    response.setHeader(
      'Access-Control-Allow-Origin',
      `http://${process.env.HOST}:${process.env.PORT}`
    )
    response.setHeader('Content-Type', 'image/png')
    response.end(TINY_PNG_BYTES)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  getActiveTest()!.cleanup(() => {
    server.close()
    server.closeAllConnections()
  })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Missing test bucket address')
  const origin = `http://127.0.0.1:${address.port}`
  disk.getSignedUrl = async (path) => {
    const sequence = grants.size + 1
    const url = `/test-images/${path}?grant=${sequence}`
    grants.set(url, path === key && !(expireFirst && sequence === 1))
    return origin + url
  }
  return {
    origin,
    reads,
    expire() {
      for (const url of grants.keys()) grants.set(url, false)
    },
  }
}
