import { DateTime } from 'luxon'
import { belongsTo } from '@adonisjs/lucid/orm'
import drive from '@adonisjs/drive/services/main'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import { ZineAssetSchema } from '#database/schema'
import type { ImagePruningCutoffs } from '../../types/fanzine.js'
import User from '#models/user'
import Zine from '#models/zine'
import ZinePublication from '#models/zine_publication'
import ZineImage from '#fanzine/zine_image'
import FanzineDocument from '#fanzine/fanzine_document'
import InvalidZinePayloadException from '#exceptions/invalid_zine_payload_exception'
import type { ImageUpload } from '#validators/zine_asset'
import type ImagePayload from '#fanzine/image_payload'
import ZineQuotaExceededException from '#exceptions/zine_quota_exceeded_exception'

// Only transitional libraries need to inspect saved documents. After the
// switch the file references alone determine charges for both versions.
const PROJECT_IMAGES = `
  WITH legacy AS MATERIALIZED (
    SELECT z.id FROM zines z WHERE z.user_id = (SELECT id FROM owner)
    AND (z.owned_images_at IS NULL OR EXISTS (
      SELECT 1 FROM zine_asset_files f
      WHERE f.user_id = z.user_id AND f.zine_id = z.id AND f.is_referenced IS NULL
    ))
  )
  SELECT z.id AS zine_id, image.key AS sha256
  FROM zines z, json_each(z.document, '$.assets') image WHERE z.id IN legacy
  UNION
  SELECT p.zine_id, image.key AS sha256
  FROM zine_publications p, json_each(p.document, '$.assets') image
  WHERE p.user_id = (SELECT id FROM owner) AND p.zine_id IN legacy
`

const SHARED_IMAGES = `
  SELECT p.* FROM projects p
  WHERE NOT EXISTS (
    SELECT 1 FROM zine_asset_files f
    WHERE f.user_id = (SELECT id FROM owner) AND f.zine_id = p.zine_id
      AND f.sha256 = p.sha256 AND f.is_referenced IS NOT NULL
  )
`

// A reservation protects the file after the last placement disappears. Sum
// each physical file once, regardless of how many editors have reserved it.
const CHARGES = `
  originals AS (
    SELECT a.id, a.user_id, a.sha256, a.bytes, a.released_at,
      EXISTS (SELECT 1 FROM zine_asset_reservations r WHERE r.asset_id = a.id)
      OR EXISTS (
        SELECT 1 FROM zine_asset_files f
        JOIN zine_asset_file_reservations r ON r.file_id = f.id
        WHERE f.user_id = a.user_id AND f.sha256 = a.sha256 AND f.is_referenced IS NULL
      ) AS reserved
    FROM zine_assets a WHERE a.storage_key IS NOT NULL
  ), shared_charges AS (
    SELECT * FROM originals WHERE released_at IS NULL OR reserved
  ), files AS (
    SELECT f.user_id, CASE WHEN f.is_referenced THEN f.zine_id END AS zine_id, f.sha256, a.bytes,
      EXISTS (SELECT 1 FROM zine_asset_file_reservations r
              WHERE r.file_id = f.id AND NOT r.is_staged) AS reserved
    FROM zine_asset_files f
    JOIN zine_assets a ON a.user_id = f.user_id AND a.sha256 = f.sha256
    WHERE f.is_referenced IS NOT NULL
  ), file_charges AS (
    SELECT * FROM files WHERE zine_id IS NOT NULL OR reserved
  )
`

// Scope each branch before combining them so SQLite can use the user indexes
// even when the owner is a correlated row in the admin directory.
const ACCOUNT_CHARGES = `
  ${CHARGES},
  account_originals AS (SELECT * FROM shared_charges WHERE user_id = (SELECT id FROM owner)),
  account_files AS (SELECT * FROM file_charges WHERE user_id = (SELECT id FROM owner))
`

// The library and unpublish estimates share the same per-project accounting.
const IMAGE_USAGE = `
  ${ACCOUNT_CHARGES},
  projects AS MATERIALIZED (${PROJECT_IMAGES}),
  shared AS (${SHARED_IMAGES}),
  usage AS (
    SELECT s.zine_id, a.sha256, a.bytes, COUNT(s.zine_id) OVER (PARTITION BY a.id) + a.reserved AS projects,
      ROW_NUMBER() OVER (PARTITION BY a.id) AS position,
      COUNT(s.zine_id) OVER (PARTITION BY a.id) > 1 AS transitioning
    FROM account_originals a LEFT JOIN shared s ON s.sha256 = a.sha256
    UNION ALL
    SELECT zine_id, sha256, bytes, (zine_id IS NOT NULL) + reserved, 1, 0 FROM account_files
  )
`

const TOTAL_BYTES = `${ACCOUNT_CHARGES}
  SELECT COALESCE(SUM(bytes), 0) AS total FROM (
    SELECT bytes FROM account_originals UNION ALL SELECT bytes FROM account_files
  )`

// Global maintenance. Each file has its own grace period and reservations.
const AGED_FILES = `
  SELECT * FROM zine_asset_files WHERE COALESCE(updated_at, created_at) < :cutoff
`

const UNUSED_FILES = `
  SELECT f.id, f.storage_key, a.bytes
  FROM files f
  JOIN zine_assets a ON a.user_id = f.user_id AND a.sha256 = f.sha256
  LEFT JOIN referenced r ON r.user_id = f.user_id AND r.zine_id = f.zine_id AND r.sha256 = f.sha256
  WHERE r.zine_id IS NULL
    AND (f.is_referenced IS NOT NULL OR (
      (a.released_at IS NULL OR a.released_at < :cutoff)
      AND NOT EXISTS (
        SELECT 1 FROM zine_asset_reservations
        WHERE asset_id = a.id AND created_at >= :reservationCutoff
      )
    ))
    AND NOT EXISTS (
      SELECT 1 FROM zine_asset_file_reservations
      WHERE file_id = f.id AND created_at >= :reservationCutoff
    )
`

// Read each document once per batch, even when hundreds of its files are candidates.
const UNUSED_FILE_BATCH = `
  WITH files AS MATERIALIZED (
    ${AGED_FILES} AND id IN (SELECT value FROM json_each(:ids))
  ), referenced AS MATERIALIZED (
    SELECT z.user_id, z.id AS zine_id, image.key AS sha256
    FROM zines z, json_each(z.document, '$.assets') image
    WHERE z.id IN (SELECT zine_id FROM files)
    UNION ALL
    SELECT p.user_id, p.zine_id, image.key
    FROM zine_publications p, json_each(p.document, '$.assets') image
    WHERE p.zine_id IN (SELECT zine_id FROM files)
  )
  ${UNUSED_FILES}
`

export default class ZineAsset extends ZineAssetSchema {
  static async writeTransaction<T>(
    callback: (trx: TransactionClientContract) => Promise<T>
  ): Promise<T> {
    return db.transaction(async (trx) => {
      // Global zero-row write: acquires SQLite's write lock before reads so WAL
      // read-to-write upgrades honor busy_timeout instead of failing immediately
      // with SQLITE_BUSY, and concurrent quota sums serialize cleanly.
      await trx.rawQuery('DELETE FROM zine_asset_reservations WHERE 1 = 0')
      return callback(trx)
    })
  }
  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>

  // The caller authorizes the draft or snapshot. A missing owned file must never
  // resolve to the account original, even if a sibling has the same image.
  static #filesFor(source: Zine | ZinePublication, client?: TransactionClientContract) {
    const zineId = source instanceof ZinePublication ? source.zineId : source.id
    return ZineAsset.query({ client })
      .join('zines as z', 'z.user_id', 'zine_assets.user_id')
      .leftJoin('zine_asset_files as f', (join) => {
        join
          .on('f.zine_id', 'z.id')
          .on('f.user_id', 'zine_assets.user_id')
          .on('f.sha256', 'zine_assets.sha256')
          // A staged migration file only becomes readable when both versions switch.
          .on(function () {
            this.onNotNull('z.owned_images_at').orOnNotNull('f.is_referenced')
          })
      })
      .where('z.id', zineId)
      .where('zine_assets.user_id', source.userId)
      .where((scope) =>
        scope
          .whereNotNull('f.id')
          .orWhere((legacy) =>
            legacy.whereNull('z.owned_images_at').whereNotNull('zine_assets.storage_key')
          )
      )
      .select('zine_assets.sha256', 'zine_assets.mime_type')
      .select((client ?? db).raw('COALESCE(f.storage_key, zine_assets.storage_key) AS storage_key'))
  }

  static async referencedFile(source: Zine | ZinePublication, sha256: string) {
    if (!source.referencesAsset(sha256)) return null
    const asset = await ZineAsset.#filesFor(source).where('zine_assets.sha256', sha256).first()
    if (!asset?.storageKey) return null
    return { storageKey: asset.storageKey, mimeType: asset.mimeType }
  }

  static async draftFiles(zine: Zine, missingImageMessage: string) {
    const hashes = FanzineDocument.parse(zine.document).referencedAssetIds()
    if (!hashes.length) return []
    // Older drafts can contain stale asset tables. Only read placed images
    // that the draft itself can serve, even when the owner has a shared file.
    const stored = FanzineDocument.storedAssetIds(zine.document)
    const assets = await ZineAsset.#filesFor(zine)
      .select('zine_assets.bytes', 'zine_assets.natural_width', 'zine_assets.natural_height')
      .whereIn('zine_assets.sha256', stored)
    if (assets.length !== hashes.length)
      throw new InvalidZinePayloadException(missingImageMessage, 'missingImage')
    return ZineAsset.#checkOriginals(assets, missingImageMessage)
  }

  static async attachCopies(
    copy: Zine,
    files: { sha256: string; image: ZineImage }[],
    client: TransactionClientContract
  ) {
    // SQLite limits a compound SELECT (used by Knex for multi-row inserts) to 500 terms.
    const now = DateTime.now().toSQL()
    for (let offset = 0; offset < files.length; offset += 500) {
      await client.table('zine_asset_files').multiInsert(
        files.slice(offset, offset + 500).map(({ sha256, image }) => ({
          user_id: copy.userId,
          zine_id: copy.id,
          sha256,
          storage_key: image.key,
          created_at: now,
          is_referenced: true,
        }))
      )
    }
  }

  static async signedUrlsFor(source: Zine | ZinePublication) {
    const urls: Record<string, string> = {}
    if (!ZineImage.usesR2 || !source.document) return urls

    const hashes = FanzineDocument.storedAssetIds(source.document)
    if (!hashes.length) return urls

    const assets = await ZineAsset.#filesFor(source).whereIn('zine_assets.sha256', hashes)
    await Promise.all(
      assets.map(async (asset) => {
        if (!asset.storageKey) return
        const url = await new ZineImage(asset.storageKey, asset.mimeType).signedUrl()
        if (url) urls[asset.sha256] = url
      })
    )
    return urls
  }

  static async migrationReferences(userId: number, trx: TransactionClientContract) {
    // Use the same placement rules as the authorized editor and reader.
    // Older asset tables can include unused entries. Keep document JSON out
    // of the file list and bound the number of pages in memory at once.
    const references: [number, string, boolean][] = []
    let afterId = 0
    while (true) {
      const zines = await Zine.query({ client: trx })
        .select('id', 'document')
        .where('userId', userId)
        .where('id', '>', afterId)
        .preload('publication', (publication) =>
          publication.select('zineId', 'document').where('userId', userId)
        )
        .orderBy('id')
        .limit(10)
      if (!zines.length) break
      for (const zine of zines) {
        afterId = zine.id
        const hashes = new Set(FanzineDocument.storedAssetIds(zine.document))
        const snapshot = zine.publication?.document
        if (snapshot) {
          for (const hash of FanzineDocument.storedAssetIds(snapshot)) hashes.add(hash)
        }
        // An older document can still list an image after its last placement
        // was removed. Release that charge without copying or granting access.
        const listed = new Set([
          ...Object.keys(zine.document.assets ?? {}),
          ...Object.keys(snapshot?.assets ?? {}),
        ])
        for (const hash of listed) references.push([zine.id, hash, hashes.has(hash)])
      }
    }
    return JSON.stringify(references)
  }

  static async migrationState(userId: number, references: string, trx: TransactionClientContract) {
    // All document writes advance either the editable version or the snapshot
    // revision. Recheck these and the file keys without parsing pages under lock.
    const versions: {
      id: number
      version: number
      revision: number | null
      switched: number
      staged: number
    }[] = await trx.rawQuery(
      `SELECT z.id, z.version, p.revision, z.owned_images_at IS NOT NULL AS switched,
           EXISTS(SELECT 1 FROM zine_asset_files f
                  WHERE f.user_id = z.user_id AND f.zine_id = z.id AND f.is_referenced IS NULL) AS staged
         FROM zines z LEFT JOIN zine_publications p ON p.zine_id = z.id AND p.user_id = z.user_id
         WHERE z.user_id = ? ORDER BY z.id`,
      [userId]
    )
    const files: {
      zineId: number
      sha256: string
      bytes: number
      switched: number
      placed: number
      key: string | null
      original: string | null
      countedSeparately: number
      charged: number
    }[] = await trx.rawQuery(
      `WITH owner(id) AS (SELECT ?), projects AS (
           SELECT json_extract(value, '$[0]') AS zine_id, json_extract(value, '$[1]') AS sha256, json_extract(value, '$[2]') AS placed
           FROM json_each(?)
         )
         SELECT p.zine_id AS zineId, p.sha256, p.placed, a.bytes,
                z.owned_images_at IS NOT NULL AS switched, f.storage_key AS key, a.storage_key AS original,
                f.is_referenced IS NOT NULL AS countedSeparately, a.released_at IS NULL AND a.storage_key IS NOT NULL AS charged
         FROM projects p
         JOIN zines z ON z.id = p.zine_id AND z.user_id = (SELECT id FROM owner)
         LEFT JOIN zine_assets a ON a.user_id = (SELECT id FROM owner) AND a.sha256 = p.sha256
         LEFT JOIN zine_asset_files f ON f.user_id = a.user_id AND f.zine_id = p.zine_id AND f.sha256 = p.sha256
         WHERE p.placed OR (a.storage_key IS NOT NULL AND a.released_at IS NULL AND f.is_referenced IS NULL)
         ORDER BY p.zine_id, p.sha256`,
      [userId, references]
    )
    if (files.some((file) => !file.bytes)) throw new Error('Missing image metadata')
    // Older reservations may outlive their placements, even when the editor
    // has removed the last saved reference. Let that save finish or expire.
    const [pending] = await trx.rawQuery(
      `SELECT 1 FROM zine_assets a JOIN zine_asset_reservations r ON r.asset_id = a.id
       WHERE a.user_id = ?
       UNION ALL
       SELECT 1 FROM zine_asset_files f JOIN zine_asset_file_reservations r ON r.file_id = f.id
       WHERE f.user_id = ? AND f.is_referenced IS NULL LIMIT 1`,
      [userId, userId]
    )
    return { versions, files, pending: Boolean(pending) }
  }

  static async retirableOriginals(
    userId: number,
    cutoff: string,
    afterId: number,
    client?: TransactionClientContract
  ) {
    const rows: { id: number; storage_key: string; sha256: string; bytes: number }[] = await (
      client ?? db
    )
      .from('zine_assets')
      .select('id', 'storage_key', 'sha256', 'bytes')
      .where('user_id', userId)
      .where('id', '>', afterId)
      .whereNotNull('storage_key')
      // A legacy upload without a saved placement can predate reservations.
      // Use the same orphan grace as pruning once all readers have switched.
      .whereRaw('COALESCE(released_at, created_at) < ?', [cutoff])
      .orderBy('id')
      .limit(100)
    return rows
  }

  static async retirementCopies(
    userId: number,
    ids: number[],
    verifiedCount: number,
    trx: TransactionClientContract
  ) {
    // CROSS JOIN keeps SQLite on the batch IDs, then the (user_id, sha256)
    // index. One extra row detects copies added during Drive verification.
    return trx.rawQuery(
      `SELECT a.storage_key AS original, a.bytes, f.zine_id AS zineId, f.sha256,
              f.storage_key AS key, z.version, p.revision
       FROM json_each(?) batch
       CROSS JOIN zine_assets a ON a.id = batch.value
       CROSS JOIN zine_asset_files f ON f.user_id = a.user_id AND f.sha256 = a.sha256
       CROSS JOIN zines z ON z.user_id = f.user_id AND z.id = f.zine_id
       LEFT JOIN zine_publications p ON p.user_id = z.user_id AND p.zine_id = z.id
       WHERE a.user_id = ? AND f.is_referenced = 1 AND z.owned_images_at IS NOT NULL
       ORDER BY a.id, f.zine_id LIMIT ?`,
      [JSON.stringify(ids), userId, verifiedCount + 1]
    )
  }

  static async retireOriginals(userId: number, ids: number[], trx: TransactionClientContract) {
    const batch = JSON.stringify(ids)
    // A legacy editor can still reserve an original or a staged copy while
    // verification runs. Probe only the assets about to be detached.
    const [blocked] = await trx.rawQuery(
      `SELECT 1 FROM json_each(?) batch
       CROSS JOIN zine_assets a ON a.id = batch.value
       WHERE a.user_id = ?
         AND (EXISTS (SELECT 1 FROM zine_asset_reservations WHERE asset_id = a.id)
           OR EXISTS (
             SELECT 1 FROM zine_asset_files f
             WHERE f.user_id = a.user_id AND f.sha256 = a.sha256 AND f.is_referenced IS NULL
               AND (f.zine_id IS NOT NULL OR EXISTS (
                 SELECT 1 FROM zine_asset_file_reservations WHERE file_id = f.id
               ))
           )) LIMIT 1`,
      [batch, userId]
    )
    if (blocked) throw new Error('Pending legacy upload. Retry after save or cleanup.')

    // Queue only the reverified IDs, in the same commit that detaches the keys.
    // Failed Drive deletions are retried by the regular pruning command.
    await trx.rawQuery(
      `INSERT INTO zine_asset_deletions(storage_key, bytes)
       SELECT storage_key, bytes FROM zine_assets
       WHERE user_id = ? AND id IN (SELECT value FROM json_each(?))`,
      [userId, batch]
    )
    const removed = await trx.rawQuery(
      `UPDATE zine_assets SET storage_key = NULL
       WHERE user_id = ? AND id IN (SELECT value FROM json_each(?))
       RETURNING id`,
      [userId, batch]
    )
    if (removed.length !== ids.length) throw new Error('Originals changed. Retry.')
  }

  static async storageForUser(userId: number) {
    const rows: {
      zine_id: number | null
      exclusive: number
      usage: number
      charged: number
      transitioning: number
    }[] = await db.rawQuery(
      `WITH owner(id) AS (SELECT ?), ${IMAGE_USAGE}
      SELECT zine_id,
        SUM(CASE WHEN projects <= 1 THEN bytes ELSE 0 END) AS exclusive,
        SUM(bytes) AS usage,
        MAX(transitioning) AS transitioning,
        SUM(CASE WHEN position = 1 THEN bytes ELSE 0 END) AS charged
      FROM usage GROUP BY zine_id`,
      [userId]
    )
    return rows
  }

  static async reclaimableOnUnpublish(
    zine: Zine,
    removed: string[],
    trx: TransactionClientContract
  ) {
    if (!removed.length) return 0
    const [row] = await trx.rawQuery(
      `WITH owner(id) AS (SELECT ?), ${IMAGE_USAGE}
       SELECT COALESCE(SUM(bytes), 0) AS total FROM usage
       WHERE zine_id = ? AND projects = 1 AND sha256 IN (SELECT value FROM json_each(?))`,
      [zine.userId, zine.id, JSON.stringify(removed)]
    )
    return Number(row.total)
  }

  static async startFileGracePeriod(zine: Zine, removed: string[], trx: TransactionClientContract) {
    if (!removed.length) return []
    // A snapshot can retain a removed draft image and vice versa. Check only
    // this destination while the write lock protects both versions.
    const owned: { sha256: string; is_referenced: number | null }[] = await trx.rawQuery(
      `UPDATE zine_asset_files
       SET updated_at = :now,
           is_referenced = CASE WHEN is_referenced IS NULL THEN NULL ELSE sha256 IN (
             SELECT image.key FROM zines z, json_each(z.document,'$.assets') image
             WHERE z.user_id = :userId AND z.id = :id
             UNION ALL
             SELECT image.key FROM zine_publications p, json_each(p.document,'$.assets') image
             WHERE p.user_id = :userId AND p.zine_id = :id
           ) END
       WHERE user_id = :userId AND zine_id = :id AND sha256 IN (SELECT value FROM json_each(:removed))
       RETURNING sha256, is_referenced`,
      {
        userId: zine.userId,
        id: zine.id,
        now: DateTime.now().toSQL()!,
        removed: JSON.stringify(removed),
      }
    )
    const independent = new Set(
      owned.filter((file) => file.is_referenced !== null).map((file) => file.sha256)
    )
    return removed.filter((hash) => !independent.has(hash))
  }

  static async releaseUnused(userId: number, removed: string[], trx: TransactionClientContract) {
    if (!removed.length) return

    // Only the references just removed can release space. Unrelated pending uploads stay charged.
    await ZineAsset.query({ client: trx })
      .where('userId', userId)
      .whereIn('sha256', removed)
      .whereRaw(
        `sha256 NOT IN (
        WITH owner(id) AS (SELECT ?), projects AS (${PROJECT_IMAGES}), shared AS (${SHARED_IMAGES})
        SELECT sha256 FROM shared
      )`,
        [userId]
      )
      .update({ releasedAt: DateTime.now().toSQL() })
  }

  // Correlate the admin directory total to each user in the requested page.
  static adminStorageTotal() {
    return db.raw(`(WITH owner(id) AS (SELECT users.id), ${TOTAL_BYTES}) AS usedBytes`)
  }

  static async adminImageTotals() {
    // Global totals for admin.access, including the same pending uploads as the account meters.
    const [row] = await db.rawQuery(
      `WITH ${CHARGES}
       SELECT COUNT(*) AS images, COALESCE(SUM(bytes), 0) AS bytes FROM (
         SELECT bytes FROM shared_charges UNION ALL SELECT bytes FROM file_charges
       )`
    )
    return { images: Number(row.images), bytes: Number(row.bytes) }
  }

  static async totalBytesForUser(
    userId: number,
    client?: TransactionClientContract
  ): Promise<number> {
    const [row] = await (client ?? db).rawQuery(`WITH owner(id) AS (SELECT ?), ${TOTAL_BYTES}`, [
      userId,
    ])
    return Number(row.total)
  }

  // An incoming image may displace a private one. Bound temporary storage across
  // all tabs of this fanzine. Only the final transaction can establish which
  // images actually disappear, including legacy shared files and reservations.
  static async #replacementSpace(zine: Zine, hash: string, client: TransactionClientContract) {
    const [row] = await client.rawQuery(
      `SELECT
        COALESCE(SUM(CASE WHEN a.sha256 IN (
          SELECT value FROM json_each(:hashes)
          EXCEPT
          SELECT image.key FROM zine_publications p, json_each(p.document, '$.assets') image
          WHERE p.user_id = :user AND p.zine_id = :id
        ) THEN a.bytes END), 0) AS outgoing,
        COALESCE(SUM(CASE WHEN f.is_referenced = 0 AND f.sha256 != :hash AND EXISTS (
          SELECT 1 FROM zine_asset_file_reservations r WHERE r.file_id = f.id AND r.is_staged
        ) THEN a.bytes END), 0) AS staged,
        (SELECT COALESCE(SUM(font.bytes), 0)
          FROM zine_fonts ref JOIN font_files font ON font.id = ref.font_file_id
          WHERE ref.zine_id = :id AND ref.user_id = :user AND font.user_id = :user
          AND NOT EXISTS (SELECT 1 FROM library_fonts WHERE font_file_id = font.id)
          AND NOT EXISTS (SELECT 1 FROM zine_fonts other WHERE other.user_id = :user
            AND other.font_file_id = font.id AND other.zine_id != :id)) AS exclusive_fonts
       FROM zine_assets a LEFT JOIN zine_asset_files f
         ON f.user_id = a.user_id AND f.sha256 = a.sha256 AND f.zine_id = :id
       WHERE a.user_id = :user`,
      {
        user: zine.userId,
        id: zine.id,
        hashes: JSON.stringify(Object.keys(zine.document.assets)),
        hash,
      }
    )
    return row.outgoing + row.exclusive_fonts - row.staged
  }

  static async reserveUpload(
    user: User,
    image: ImagePayload,
    { uploadSession: editor, zineId, source, replacementVersion }: ImageUpload,
    message: string,
    client: TransactionClientContract,
    uploaded?: ZineImage
  ) {
    const sha256 = image.sha256()
    const destination = Zine.query({ client }).where('userId', user.id)
    const zine = zineId
      ? await destination.where('id', zineId).firstOrFail()
      : await destination.where('handoffKey', editor).first()
    if (zineId && replacementVersion) zine?.assertVersion(replacementVersion)
    const files = client.from('zine_asset_files').where('user_id', user.id).where('sha256', sha256)
    const file = zine
      ? await files.where('zine_id', zine.id).first()
      : await files.where('creation_key', editor).first()

    let asset = await ZineAsset.query({ client })
      .where('userId', user.id)
      .where('sha256', sha256)
      .first()

    // A lost first-save response can replay a completed upload. The creation
    // key is no longer an editor session and must not reserve the file again.
    if (!zineId && zine) {
      if (!file || !asset) throw new InvalidZinePayloadException()
      return { asset, created: false, key: null, replay: zine }
    }
    const migrationPending = file?.is_referenced === null && !zine?.ownedImagesAt
    const legacy =
      (!file || migrationPending) && zine ? await zine.legacyImageReferences(editor, client) : []
    if (asset?.storageKey && zine && legacy.includes(sha256)) {
      await client
        .table('zine_asset_reservations')
        .insert({
          asset_id: asset.id,
          editor: `${zine.id}:${editor}`,
          created_at: DateTime.now().toSQL(),
        })
        .onConflict(['asset_id', 'editor'])
        .merge(['created_at'])
      return { asset, created: false, key: asset.storageKey }
    }
    if (migrationPending) throw new InvalidZinePayloadException()
    const before = await user.storageBytes(client)
    let stageReplacement = false
    if (!file || (replacementVersion && !file.is_referenced)) {
      const limits = await user.limits(client)
      const available = Math.max(0, limits.maxAssetBytes - before)
      if (zine && zineId && replacementVersion && image.byteLength() > available) {
        const space = await ZineAsset.#replacementSpace(zine, sha256, client)
        stageReplacement = image.byteLength() <= available + space
      }
      if (!file && !source && !stageReplacement && image.byteLength() > available) {
        throw new ZineQuotaExceededException(message, !limits.isPro)
      }
      if (!file && !uploaded) return { needsUpload: true }
    }

    if (!asset) {
      // Files share immutable image metadata through their composite FK.
      // Only a destination file carries a key for new uploads.
      const dims = image.dimensions()
      asset = await ZineAsset.create(
        {
          userId: user.id,
          sha256,
          storageKey: null,
          releasedAt: DateTime.now(),
          mimeType: image.mimeType(),
          bytes: image.byteLength(),
          naturalWidth: dims?.width ?? null,
          naturalHeight: dims?.height ?? null,
        },
        { client }
      )
    }
    const now = DateTime.now().toSQL()
    let fileId: number
    let key: string
    if (file) {
      fileId = file.id
      key = file.storage_key
    } else {
      key = uploaded!.key
      const [id] = await client.table('zine_asset_files').insert({
        user_id: user.id,
        zine_id: zine?.id ?? null,
        creation_key: zine ? null : editor,
        is_referenced: false,
        sha256,
        storage_key: key,
        created_at: now,
      })
      fileId = id
    }
    await client
      .table('zine_asset_file_reservations')
      .insert({ file_id: fileId, editor, created_at: now, is_staged: stageReplacement })
      .onConflict(['file_id', 'editor'])
      .merge(['created_at'])
    if (source && !zine) {
      // A conflict copy replaces this editor's pending charge, never a saved
      // placement, another tab's reservation or the source file itself.
      await client
        .from('zine_asset_reservations')
        .where('asset_id', asset.id)
        .where('editor', `${source.id}:${source.editor}`)
        .delete()
      await client
        .from('zine_asset_file_reservations')
        .where('editor', source.editor)
        .whereIn(
          'file_id',
          client
            .from('zine_asset_files')
            .select('id')
            .where('user_id', user.id)
            .where('zine_id', source.id)
            .where('sha256', sha256)
        )
        .delete()
    }
    await user.checkStorage(before, message, client)
    return { asset, created: !file, key }
  }

  // Undo reuses the saved URL. Protect the current snapshot's files before
  // storage I/O so a simultaneous unpublish cannot release them mid-save.
  static async #reserveReturningImages(zine: Zine, hashes: string[], editor: string) {
    const snapshot = zine.publication?.document
    if (!snapshot) return
    const returning = hashes.filter((hash) => Object.hasOwn(snapshot.assets, hash))
    if (!returning.length) return

    await ZineAsset.writeTransaction(async (trx) => {
      const assets = await ZineAsset.#authorizedFiles(zine, returning, editor, trx)
      const now = DateTime.now().toSQL()
      // Some migrated files still share the original's charge. Reserve the
      // file the editor reads so the save consumes the right reservation.
      const charged = assets.filter((asset) => asset.$extras.is_referenced ?? !asset.releasedAt)
      const files = charged
        .filter((asset) => asset.$extras.file_id)
        .map((asset) => ({ file_id: asset.$extras.file_id, editor, created_at: now }))
      const shared = charged
        .filter((asset) => !asset.$extras.file_id)
        .map(({ id }) => ({ asset_id: id, editor: `${zine.id}:${editor}`, created_at: now }))
      // Knex uses a compound SELECT for inserts, limited to 500 terms in SQLite.
      for (let offset = 0; offset < files.length; offset += 500) {
        await trx
          .table('zine_asset_file_reservations')
          .multiInsert(files.slice(offset, offset + 500))
          .onConflict(['file_id', 'editor'])
          .merge(['created_at'])
      }
      for (let offset = 0; offset < shared.length; offset += 500) {
        await trx
          .table('zine_asset_reservations')
          .multiInsert(shared.slice(offset, offset + 500))
          .onConflict(['asset_id', 'editor'])
          .merge(['created_at'])
      }
    })
  }

  // Check new originals outside the SQLite write lock. The transaction verifies
  // their destination again in case a reservation expired during storage I/O.
  static async checkUploads(
    userId: number,
    document: FanzineDocument,
    missingImageMessage: string,
    editor?: string,
    previous?: Zine
  ) {
    const hashes = document
      .referencedAssetIds()
      .filter((hash) => !Object.hasOwn(previous?.document.assets ?? {}, hash))
    if (!hashes.length) return
    if (previous) {
      if (editor) await ZineAsset.#reserveReturningImages(previous, hashes, editor)
      const assets = await ZineAsset.#authorizedFiles(previous, hashes, editor)
      await ZineAsset.#checkOriginals(assets, missingImageMessage)
      return
    }
    const files = await db
      .from('zine_asset_files')
      .where('user_id', userId)
      .where('creation_key', editor!)
      .whereIn('sha256', hashes)
      .select('storage_key as storageKey')
    await ZineAsset.#checkOriginals(files, missingImageMessage)
  }

  static async #checkOriginals<T extends { storageKey: string | null }>(
    files: T[],
    message: string
  ) {
    const stored = files.filter((file): file is T & { storageKey: string } => !!file.storageKey)
    if (files.length !== stored.length)
      throw new InvalidZinePayloadException(message, 'missingImage')
    // Limit simultaneous Drive requests even for a document with hundreds of images.
    for (let offset = 0; offset < files.length; offset += 8) {
      await Promise.all(
        stored.slice(offset, offset + 8).map(async ({ storageKey }) => {
          if (!(await drive.use().exists(storageKey)))
            throw new InvalidZinePayloadException(message, 'missingImage')
        })
      )
    }
    return stored
  }

  static async #authorizedFiles(
    zine: Zine,
    hashes: string[],
    editor?: string,
    client?: TransactionClientContract
  ) {
    if (!hashes.length) return []
    const legacy = await zine.legacyImageReferences(editor, client)
    return ZineAsset.#filesFor(zine, client)
      .select(
        'zine_assets.id',
        'zine_assets.released_at',
        'f.id as file_id',
        'zine_assets.bytes',
        'zine_assets.natural_width',
        'zine_assets.natural_height',
        'f.is_referenced'
      )
      .whereIn('zine_assets.sha256', hashes)
      .where((scope) => scope.whereNotNull('f.id').orWhereIn('zine_assets.sha256', legacy))
  }

  static async verifyDocument(
    zine: Zine,
    document: FanzineDocument,
    client: TransactionClientContract,
    missingImageMessage: string,
    editor?: string
  ) {
    const hashes = [...document.referencedAssetIds()]
    if (zine.handoffKey && zine.handoffKey === editor) {
      await client
        .from('zine_asset_files')
        .where('user_id', zine.userId)
        .where('creation_key', editor)
        .update({ zine_id: zine.id, creation_key: null })
    }
    const assets = await ZineAsset.#authorizedFiles(zine, hashes, editor, client)
    const verified = document.withVerifiedAssets(assets, missingImageMessage)
    if (hashes.length) {
      await client
        .from('zine_asset_files')
        .where('user_id', zine.userId)
        .where('zine_id', zine.id)
        .whereIn('sha256', hashes)
        .where('is_referenced', false)
        .update({ is_referenced: true })
    }
    const legacy = assets
      .filter((asset) => asset.$extras.is_referenced === null)
      .map((asset) => asset.sha256)
    if (legacy.length) {
      await ZineAsset.query({ client })
        .where('userId', zine.userId)
        .whereIn('sha256', legacy)
        .whereNotNull('releasedAt')
        .update({ releasedAt: null })
    }
    if (editor) await ZineAsset.releaseReservations(zine, editor, client)
    return verified
  }

  static async releaseReservations(zine: Zine, editor: string, client: TransactionClientContract) {
    if (!zine.ownedImagesAt) {
      await client
        .from('zine_asset_reservations')
        .where('editor', `${zine.id}:${editor}`)
        .whereIn('asset_id', client.from('zine_assets').select('id').where('user_id', zine.userId))
        .delete()
    }
    await client
      .from('zine_asset_file_reservations')
      .where('editor', editor)
      .whereIn(
        'file_id',
        client
          .from('zine_asset_files')
          .select('id')
          .where('user_id', zine.userId)
          .where('zine_id', zine.id)
      )
      .delete()
  }

  static async summarizeOrphansBefore(
    cutoffs: ImagePruningCutoffs,
    client: TransactionClientContract
  ) {
    // Maintenance spans all users. Match both the owner and the hash in either kind of document.
    const [row] = await client.rawQuery(
      `WITH files AS (${AGED_FILES}), referenced AS MATERIALIZED (
        SELECT z.user_id, z.id AS zine_id, image.key AS sha256 FROM zines z, json_each(z.document, '$.assets') image
        UNION ALL
        SELECT p.user_id, p.zine_id, image.key FROM zine_publications p, json_each(p.document, '$.assets') image
      )
      SELECT COUNT(*) AS total_count, COALESCE(SUM(bytes), 0) AS total_bytes FROM (
        SELECT bytes FROM zine_asset_deletions
        UNION ALL SELECT bytes FROM (${UNUSED_FILES})
        UNION ALL
        SELECT a.bytes
        FROM zine_assets a LEFT JOIN referenced r ON r.user_id = a.user_id AND r.sha256 = a.sha256
        WHERE a.storage_key IS NOT NULL AND COALESCE(a.released_at, a.created_at) < :cutoff AND r.sha256 IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM zine_asset_reservations r WHERE r.asset_id = a.id AND r.created_at >= :reservationCutoff
          )
          AND NOT EXISTS (
            SELECT 1 FROM zine_asset_files f
            WHERE f.user_id = a.user_id AND f.sha256 = a.sha256
              AND (COALESCE(f.updated_at, f.created_at) >= :cutoff OR EXISTS (
                SELECT 1 FROM zine_asset_file_reservations live
                WHERE live.file_id = f.id AND live.created_at >= :reservationCutoff
              ))
          )
      )`,
      cutoffs
    )
    return { count: Number(row.total_count), totalBytes: Number(row.total_bytes) }
  }

  static async pruneOwnedFiles(cutoffs: ImagePruningCutoffs, limit: number) {
    let afterId: number | undefined = 0
    while (afterId !== undefined) {
      // Global maintenance. Bound the reference scan, including batches with no orphans.
      const candidates = await db
        .from('zine_asset_files')
        .select('id')
        .where('id', '>', afterId)
        .orderBy('id')
        .limit(limit)
      if (!candidates.length) return
      // Only a full batch can have a successor.
      afterId = candidates[limit - 1]?.id
      const unused: { id: number }[] = await db.rawQuery(UNUSED_FILE_BATCH, {
        ...cutoffs,
        ids: JSON.stringify(candidates.map(({ id }) => id)),
      })
      if (!unused.length) continue

      // Recheck only this batch under the lock in case an editor restored a file.
      await ZineAsset.writeTransaction(async (trx) => {
        const files: { id: number; storage_key: string; bytes: number }[] = await trx.rawQuery(
          UNUSED_FILE_BATCH,
          { ...cutoffs, ids: JSON.stringify(unused.map(({ id }) => id)) }
        )
        if (!files.length) return
        await trx
          .table('zine_asset_deletions')
          .multiInsert(files.map(({ storage_key, bytes }) => ({ storage_key, bytes })))
        await trx
          .from('zine_asset_files')
          .whereIn(
            'id',
            files.map(({ id }) => id)
          )
          .delete()
      })
    }
  }

  static async pruneBatch(cutoff: DateTime, afterId: number, limit: number) {
    // Global maintenance. Recheck references and remove rows atomically before deleting their
    // unique files. Only inspect documents of users in this batch.
    const candidates = await ZineAsset.query()
      .select('id')
      .where('id', '>', afterId)
      .where('createdAt', '<', cutoff.toSQL()!)
      .orderBy('id', 'asc')
      .limit(limit)
    const lastId = candidates.at(-1)?.id
    if (!lastId) return null

    const ids = candidates.map(({ id }) => id)
    await db.transaction(async (trx) => {
      // Maintenance spans all users but is restricted to this batch, including the owner lookup.
      const removed: { storage_key: string | null; bytes: number }[] = await trx.rawQuery(
        `WITH candidates AS MATERIALIZED (SELECT value AS id FROM json_each(?)),
        owners AS MATERIALIZED (
          SELECT DISTINCT user_id FROM zine_assets WHERE id IN candidates
        ), referenced AS MATERIALIZED (
          SELECT z.user_id, image.key AS sha256 FROM zines z, json_each(z.document, '$.assets') image
          WHERE z.user_id IN owners
          UNION
          SELECT p.user_id, image.key FROM zine_publications p, json_each(p.document, '$.assets') image
          WHERE p.user_id IN owners
        )
        DELETE FROM zine_assets
        WHERE id IN candidates AND COALESCE(released_at, created_at) < ?
          AND NOT EXISTS (SELECT 1 FROM zine_asset_reservations WHERE asset_id = zine_assets.id)
          AND NOT EXISTS (
            SELECT 1 FROM zine_asset_files f
            WHERE f.user_id = zine_assets.user_id AND f.sha256 = zine_assets.sha256
          )
          AND (user_id, sha256) NOT IN referenced
        RETURNING storage_key, bytes`,
        [JSON.stringify(ids), cutoff.toSQL()!]
      )
      const originals = removed.filter((asset) => asset.storage_key)
      if (originals.length) {
        await trx.table('zine_asset_deletions').multiInsert(originals)
      }
    })
    return lastId
  }

  static async expireReservationsBefore(cutoff: DateTime) {
    // Abandoned editor reservations expire for all accounts.
    await db.from('zine_asset_file_reservations').where('created_at', '<', cutoff.toSQL()!).delete()
    await db.from('zine_asset_reservations').where('created_at', '<', cutoff.toSQL()!).delete()
  }

  static async nextDeletionBatch(
    afterKey: string,
    limit: number
  ): Promise<{ storage_key: string; bytes: number }[]> {
    // Global cleanup includes files left by failed or interrupted runs. Keys are never reused.
    return db
      .from('zine_asset_deletions')
      .where('storage_key', '>', afterKey)
      .orderBy('storage_key')
      .limit(limit)
  }

  static async completeDeletions(storageKeys: string[]) {
    if (!storageKeys.length) return
    await db.from('zine_asset_deletions').whereIn('storage_key', storageKeys).delete()
  }
}
