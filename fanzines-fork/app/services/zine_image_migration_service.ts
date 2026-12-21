import { isDeepStrictEqual } from 'node:util'
import { DateTime } from 'luxon'
import drive from '@adonisjs/drive/services/main'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import ImagePayload from '#fanzine/image_payload'
import ZineImage from '#fanzine/zine_image'
import type User from '#models/user'
import ZineAsset from '#models/zine_asset'
import { DEFAULT_ORPHAN_GRACE_HOURS } from '#values/zine_limits'

export default class ZineImageMigrationService {
  async assess(user: User) {
    return db.transaction(async (trx) => {
      const currentBytes = await user.storageBytes(trx)
      const { maxAssetBytes: limitBytes } = await user.limits(trx)
      const references = await ZineAsset.migrationReferences(user.id, trx)
      const state = await ZineAsset.migrationState(user.id, references, trx)
      const released = new Set<string>()
      let projectedBytes = currentBytes
      for (const file of state.files) {
        if (file.countedSeparately) continue
        if (file.placed) projectedBytes += file.bytes
        if (!file.charged || released.has(file.sha256)) continue
        projectedBytes -= file.bytes
        released.add(file.sha256)
      }
      const report = {
        userId: user.id,
        currentBytes,
        projectedBytes,
        limitBytes,
        pendingLegacyUpload: state.pending,
      }
      return { report, references, state }
    })
  }

  async #checkLibrary(plan: Awaited<ReturnType<this['assess']>>, trx: TransactionClientContract) {
    const { userId } = plan.report
    const current = await ZineAsset.migrationState(userId, plan.references, trx)
    if (current.pending) throw new Error('Pending legacy upload. Retry after save or cleanup.')
    if (!isDeepStrictEqual(plan.state, current))
      throw new Error('Library changed during verification. Retry.')
  }

  async migrate(plan: Awaited<ReturnType<this['assess']>>) {
    const { userId } = plan.report
    const shared = plan.state.files.filter((file) => !file.countedSeparately)
    if (plan.state.pending) throw new Error('Pending legacy upload. Retry after save or cleanup.')
    if (!shared.length && plan.state.versions.every((zine) => zine.switched && !zine.staged)) return
    const verified: string[] = []
    const copies = []
    for (const file of shared) {
      if (!file.placed) continue
      if (
        file.key &&
        (await drive.use().exists(file.key)) &&
        (await this.#matches(file.key, file))
      ) {
        verified.push(file.key)
        continue
      }
      if (file.switched || !file.original)
        throw new Error(`Missing owned image for fanzine ${file.zineId}`)
      const key = new ZineImage(file.original).assetCopyKey(userId)
      copies.push({ ...file, original: file.original, key })
    }

    // Register keys before Drive I/O. If the process dies before cutover, the
    // unattached rows carry no charge and normal pruning can reclaim them.
    const staged = JSON.stringify(
      copies.map(({ key, zineId, sha256 }) => ({ key, zineId, sha256 }))
    )
    if (copies.length) {
      await db.rawQuery(
        `INSERT INTO zine_asset_files(user_id, sha256, storage_key, is_referenced, created_at)
         SELECT ?, value ->> 'sha256', value ->> 'key', 0, ? FROM json_each(?)`,
        [userId, DateTime.now().toSQL()!, staged]
      )
    }
    for (const copy of copies) {
      await drive.use().copy(copy.original, copy.key)
      if (!(await this.#matches(copy.key, copy)))
        throw new Error(`Image verification failed for ${copy.key}`)
    }

    await ZineAsset.writeTransaction(async (trx) => {
      await this.#checkLibrary(plan, trx)
      const now = DateTime.now().toSQL()!
      if (verified.length) {
        await trx
          .from('zine_asset_files')
          .where('user_id', userId)
          .whereRaw('storage_key IN (SELECT value FROM json_each(?))', [JSON.stringify(verified)])
          .update({ is_referenced: true, updated_at: now })
      }
      // A switched file removed before migration is still usable by Undo.
      // Detach only hidden, unverified staging keys from unswitched projects.
      await trx.rawQuery(
        `UPDATE zine_asset_files SET is_referenced = 0, updated_at = ?,
            zine_id = CASE WHEN zine_id IN (
              SELECT id FROM zines WHERE user_id = ? AND owned_images_at IS NOT NULL
            ) THEN zine_id END
         WHERE user_id = ? AND zine_id IS NOT NULL AND is_referenced IS NULL`,
        [now, userId, userId]
      )
      if (copies.length) {
        const attached = await trx.rawQuery(
          `UPDATE zine_asset_files AS f
           SET zine_id = value ->> 'zineId', is_referenced = 1, updated_at = ?
           FROM json_each(?) WHERE f.user_id = ? AND f.zine_id IS NULL
           AND f.storage_key = (value ->> 'key') AND f.sha256 = (value ->> 'sha256')
           RETURNING storage_key`,
          [now, staged, userId]
        )
        if (attached.length !== copies.length) throw new Error('Staged copy expired. Retry.')
      }
      await trx
        .from('zines')
        .where('user_id', userId)
        .whereNull('owned_images_at')
        .update({ owned_images_at: now })
      const hashes = [...new Set(shared.map((file) => file.sha256))]
      if (hashes.length) {
        await trx
          .from('zine_assets')
          .where('user_id', userId)
          .whereRaw('sha256 IN (SELECT value FROM json_each(?))', [JSON.stringify(hashes)])
          .update({ released_at: now })
      }
    })
  }

  async *retire(plan: Awaited<ReturnType<this['assess']>>) {
    const { userId } = plan.report
    if (plan.state.pending) throw new Error('Pending legacy upload. Retry after save or cleanup.')
    if (
      plan.state.versions.some((zine) => !zine.switched || zine.staged) ||
      plan.state.files.some((file) => !file.countedSeparately)
    ) {
      throw new Error('Apply the image migration before retiring originals.')
    }
    const cutoff = DateTime.now().minus({ hours: DEFAULT_ORPHAN_GRACE_HOURS }).toSQL()!
    const versions = new Map(plan.state.versions.map((zine) => [zine.id, zine]))
    const copies = Map.groupBy(plan.state.files, (file) => file.sha256)
    let afterId = 0
    while (true) {
      const originals = await ZineAsset.retirableOriginals(userId, cutoff, afterId)
      if (!originals.length) return
      const ids = originals.map((asset) => asset.id)
      const keys = new Set(originals.map((asset) => asset.storage_key))
      // Originals are in asset ID order and each group retains the assessment's
      // fanzine ID order, matching the rows rechecked under the write lock.
      const files = originals.flatMap((asset) => copies.get(asset.sha256) ?? [])
      for (const file of files) {
        if (!file.key || keys.has(file.key)) throw new Error('Missing independent image')
        if (!(await this.#matches(file.key, file)))
          throw new Error(`Image verification failed for ${file.key}`)
      }
      const verified = files.map(({ zineId, sha256, key, original, bytes }) => {
        const { version, revision } = versions.get(zineId)!
        return { zineId, sha256, key, original, bytes, version, revision }
      })

      await ZineAsset.writeTransaction(async (trx) => {
        const current = await ZineAsset.retirableOriginals(userId, cutoff, afterId, trx)
        if (!isDeepStrictEqual(originals, current)) {
          throw new Error('Originals changed during verification. Retry.')
        }
        const live = await ZineAsset.retirementCopies(userId, ids, verified.length, trx)
        if (!isDeepStrictEqual(verified, live))
          throw new Error('Library changed during verification. Retry.')
        await ZineAsset.retireOriginals(userId, ids, trx)
      })
      afterId = originals.at(-1)!.id
      yield originals.length
    }
  }

  async #matches(key: string, file: { bytes: number; sha256: string }) {
    const bytes = await drive.use().getBytes(key)
    return bytes.length === file.bytes && ImagePayload.digest(bytes) === file.sha256
  }
}
