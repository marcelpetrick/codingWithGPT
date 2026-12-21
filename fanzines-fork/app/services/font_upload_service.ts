import string from '@adonisjs/core/helpers/string'
import logger from '@adonisjs/core/services/logger'
import drive from '@adonisjs/drive/services/main'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import ZineQuotaExceededException from '#exceptions/zine_quota_exceeded_exception'
import FontFile from '#models/font_file'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { ZineDocument } from '../../types/fanzine.js'
import type Zine from '#models/zine'
import InvalidZinePayloadException from '#exceptions/invalid_zine_payload_exception'
import FontPayload from '#font/font_payload'
import type User from '#models/user'
import ZineAsset from '#models/zine_asset'

export default class FontUploadService {
  async add(user: User, font: FontPayload, notices?: string) {
    const result = await this.#enroll(user, font, notices)
    if (result !== 'upload') return result

    return this.#store(user, font, (key) => this.#enroll(user, font, notices, key))
  }

  async stage(user: User, font: FontPayload, session: string) {
    const { sha256, family, style, weight } = font
    const scope = { user_id: user.id, session, sha256 }
    if (await db.from('zine_font_uploads').where(scope).first()) return
    await this.#store(user, font, (key) =>
      ZineAsset.writeTransaction(async (client) => {
        if (await client.from('zine_font_uploads').where(scope).first()) return 'duplicate'
        // Bound uncommitted uploads separately. The save checks final usage after removals.
        const pending = await client
          .from('zine_font_uploads')
          .join('pending_font_uploads as p', 'p.storage_key', 'zine_font_uploads.storage_key')
          .where('user_id', user.id)
          .sum('p.bytes as total')
          .first()
        const limits = await user.limits(client)
        // After a downgrade, an existing set of faces can exceed the current
        // plan. Allow staging that set, then enforce no growth at commit.
        const stagedBytes = Number(pending.total) + font.bytes.length
        if (stagedBytes > limits.maxAssetBytes && stagedBytes > (await user.storageBytes(client))) {
          throw new ZineQuotaExceededException('Not enough space for font uploads', !limits.isPro)
        }
        await client
          .table('zine_font_uploads')
          .insert({ ...scope, family, style, weight, storage_key: key })
        return 'created'
      })
    )
  }

  // Only new references need proof. An existing reference belongs to the exact
  // version checked by assertCurrent, including the record's original notices.
  async verifySources(
    userId: number,
    document: ZineDocument,
    session?: string,
    previous?: ZineDocument
  ) {
    const verified = new Map<string, string>()
    if (document.schemaVersion !== 2) return verified
    const prior = previous?.schemaVersion === 2 ? previous.fonts : {}
    const hashes = Object.keys(document.fonts).filter((hash) => !prior[hash])
    if (!hashes.length) return verified

    const uploads = session
      ? await db
          .from('zine_font_uploads')
          .where({ user_id: userId, session })
          .whereIn('sha256', hashes)
      : []
    const staged = new Map(uploads.map((file) => [file.sha256, file]))
    const library = await FontFile.library(userId).whereIn(
      'sha256',
      hashes.filter((hash) => !staged.has(hash))
    )
    const byHash = new Map(library.map((file) => [file.sha256, file]))

    for (const hash of hashes) {
      const upload = staged.get(hash)
      const face = document.fonts[hash]
      const key = upload?.storage_key ?? byHash.get(hash)?.storageKey
      // A concurrent first save may have consumed this upload. Let the
      // transaction check for a committed creation before rejecting the reference.
      if (!key) continue
      // Uploads already passed the portable checks with their canonical names.
      // Older library files and alternate name pairs need verification against
      // the actual binary, outside SQLite's write lock.
      if (!upload || face.family !== upload.family || face.style !== upload.style) {
        try {
          const bytes = await drive.use().getBytes(key)
          const font = new FontPayload(Buffer.from(bytes))
          if (font.sha256 !== hash) throw new Error('Damaged font')
          font.assertPortable(face)
        } catch {
          throw new InvalidZinePayloadException('Invalid document font', 'missingFont')
        }
      }
      verified.set(hash, key)
    }
    return verified
  }

  async syncDocument(
    zine: Zine,
    document: ZineDocument | null,
    client: TransactionClientContract,
    verified = new Map<string, string>()
  ) {
    if (document?.schemaVersion !== 2 && zine.schemaVersion !== 2) return
    const { userId } = zine
    const previous = zine.document.schemaVersion === 2 ? zine.document.fonts : {}
    const keep = document?.schemaVersion === 2 ? document.fonts : {}
    const current = await FontFile.forZine(zine).useTransaction(client)
    const linked = new Map(current.map((file) => [file.sha256, file]))
    const removed = current.filter((file) => !keep[file.sha256]).map((file) => file.id)
    const discarded: { storage_key: string; bytes: number }[] = []
    if (verified.size) {
      const {
        files,
        uploaded,
        discarded: duplicates,
      } = await FontFile.claimForDocument(userId, verified, client)
      discarded.push(...duplicates)
      for (const file of files) {
        if (!uploaded.has(file.sha256)) {
          if (
            file.$extras.library_owner !== userId ||
            verified.get(file.sha256) !== file.storageKey
          ) {
            throw new InvalidZinePayloadException('Missing library font', 'missingFont')
          }
          const notice = file.$extras.notices
          if (notice && !keep[file.sha256].notices.includes(notice)) {
            throw new InvalidZinePayloadException('Missing library font notice', 'missingFont')
          }
        }
        linked.set(file.sha256, file)
      }
    }

    for (const [hash, face] of Object.entries(keep)) {
      const file = linked.get(hash)
      const prior = previous[hash]
      const notices = new Set(face.notices)
      if (
        !file ||
        file.weight !== face.weight ||
        file.bytes !== face.bytes ||
        !file.storageKey.endsWith('.' + face.path.slice(-3)) ||
        (!verified.has(hash) &&
          (!prior ||
            face.family !== prior.family ||
            face.style !== prior.style ||
            prior.notices.some((notice) => !notices.has(notice))))
      ) {
        throw new InvalidZinePayloadException('Missing or mismatched font', 'missingFont')
      }
    }
    const added = [...verified.keys()].map((hash) => linked.get(hash)!.id)
    await FontFile.attachToZine(zine, added, client)
    if (removed.length) {
      const unused = await FontFile.detachFromZine(zine, removed, client)
      discarded.push(...unused)
    }
    await this.#discard(discarded, client)
  }

  async release(userId: number, session: string, client: TransactionClientContract) {
    const abandoned = await client.rawQuery(
      `DELETE FROM pending_font_uploads WHERE storage_key IN (
        SELECT storage_key FROM zine_font_uploads WHERE user_id = ? AND session = ?
      ) RETURNING storage_key, bytes`,
      [userId, session]
    )
    await this.#discard(abandoned, client)
  }

  async #discard(
    discarded: { storage_key: string; bytes: number }[],
    client: TransactionClientContract
  ) {
    if (!discarded.length) return
    // Keys are never reused. The existing pruner retries interrupted Drive deletions.
    for (let offset = 0; offset < discarded.length; offset += 500) {
      await client.table('zine_asset_deletions').multiInsert(discarded.slice(offset, offset + 500))
    }
    client.after('commit', async () => {
      const deleted = []
      for (const { storage_key: key } of discarded) {
        try {
          await drive.use().delete(key)
          deleted.push(key)
        } catch {
          logger.warn({ key }, 'Asset cleanup will retry the unused font')
        }
      }
      try {
        await ZineAsset.completeDeletions(deleted)
      } catch {
        logger.warn('Asset cleanup will retry deleted font keys')
      }
    })
  }

  async #store<T>(user: User, font: FontPayload, commit: (key: string) => Promise<T>) {
    // Track this unique key before Drive I/O so pruning can recover an interrupted write.
    const key = `fonts/${user.id}/${string.uuid()}.${font.format}`
    await db
      .table('pending_font_uploads')
      .insert({ storage_key: key, bytes: font.bytes.length, created_at: DateTime.now().toSQL() })
    let committed = false
    try {
      // flow-allow file-uploads.md: persist exactly the bytes validated in memory.
      await drive.use().put(key, font.bytes, { contentType: 'font/' + font.format })
      const outcome = await commit(key)
      committed = outcome === 'created'
      return outcome
    } finally {
      if (!committed) {
        try {
          await drive.use().delete(key)
          await db.from('pending_font_uploads').where('storage_key', key).delete()
        } catch {
          logger.warn({ key }, 'Asset cleanup will retry the unused font upload')
        }
      }
    }
  }

  #enroll(user: User, font: FontPayload, notices?: string, key?: string) {
    // Recheck ownership and limits under the same write lock before and after Drive I/O.
    return ZineAsset.writeTransaction(async (client) => {
      const { owned, styleFileId } = await FontFile.libraryMatch(user.id, font, client)
      if (styleFileId !== undefined) return styleFileId === owned?.id ? 'duplicate' : 'conflict'
      const limits = await user.limits(client)
      if (!limits.isPro && (await FontFile.hasOtherFamily(user.id, font.familyKey(), client))) {
        return 'family'
      }
      if (owned) {
        await owned.addToLibrary(font, notices, client)
        return 'enrolled'
      }

      const used = await user.storageBytes(client)
      if (used + font.bytes.length > limits.maxAssetBytes) return 'storage'
      if (!key) return 'upload'
      // The key was minted for this request. A stale upload claimed by pruning cannot be published.
      const claimed = await client.from('pending_font_uploads').where('storage_key', key).delete()
      if (!claimed) throw new Error('Font upload expired')
      const file = await FontFile.createForUser(user.id, font, key, client)
      await file.addToLibrary(font, notices, client)
      return 'created'
    })
  }
}
