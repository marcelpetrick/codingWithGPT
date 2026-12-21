import { belongsTo, column, hasOne, scope } from '@adonisjs/lucid/orm'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { ModelQueryBuilderContract } from '@adonisjs/lucid/types/model'
import type { BelongsTo, HasOne } from '@adonisjs/lucid/types/relations'
import { ZineSchema } from '#database/schema'
import InvalidZinePayloadException from '#exceptions/invalid_zine_payload_exception'
import ZineConflictException from '#exceptions/zine_conflict_exception'
import FanzineDocument from '#fanzine/fanzine_document'
import User from '#models/user'
import ZineAsset from '#models/zine_asset'
import ZinePublication from '#models/zine_publication'
import { ZinePublicationStatus, ZinePublicationStatusSlug } from '#values/zine_publication_status'
import type { ZineDocument } from '../../types/fanzine.js'

const PUBLICATION_STATUS_FILTER = {
  active: ZinePublicationStatus.ACTIVE,
  unpublished: ZinePublicationStatus.UNPUBLISHED,
  taken_down: ZinePublicationStatus.TAKEN_DOWN,
} as const

export default class Zine extends ZineSchema {
  @column(FanzineDocument.columnCodec)
  declare document: ZineDocument

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>

  @hasOne(() => ZinePublication)
  declare publication: HasOne<typeof ZinePublication>

  static forUser = scope((query, userId: number) => {
    query.where('userId', userId)
  })

  static publicationStatus = scope<
    typeof Zine,
    (
      query: ModelQueryBuilderContract<typeof Zine>,
      status: 'draft' | 'active' | 'unpublished' | 'taken_down'
    ) => void
  >((query, status) => {
    if (status === 'draft') {
      query.doesntHave('publication')
      return
    }
    query.whereHas('publication', (pub) => pub.where('status', PUBLICATION_STATUS_FILTER[status]))
  })

  static async adminPublicationCounts() {
    // Global admin.access overview. Each fanzine has at most one publication.
    // Read both counts in one snapshot without joining every draft to the publication table.
    const byStatus = db
      .from('zine_publications')
      .select('status')
      .count('* as total')
      .groupBy('status')
    const groups = await db
      .from('zines')
      .select(db.raw('NULL AS status'))
      .count('* as total')
      .unionAll(byStatus)

    const statuses = { draft: 0, active: 0, unpublished: 0, taken_down: 0 }
    for (const group of groups) {
      const code: ZinePublicationStatus | null = group.status
      const count = Number(group.total)
      if (code === null) {
        statuses.draft += count
        continue
      }
      statuses[ZinePublicationStatusSlug[code]] = count
      statuses.draft -= count
    }
    return statuses
  }

  static async countForUser(userId: number): Promise<number> {
    const row = await Zine.query().where('userId', userId).count('* as total').first()
    return Number(row?.$extras.total ?? 0)
  }

  // Only measure the authorized catalog page. Keep document bodies and storage keys in SQLite.
  static async loadAdminStorage(zines: Zine[]) {
    if (!zines.length) return
    const rows: {
      id: number
      imageCount: number
      imageBytes: number
      totalBytes: number
      missingPreviewSize: number
    }[] = await db.rawQuery(
      `WITH ids AS (SELECT value FROM json_each(?)),
      files AS MATERIALIZED (
        SELECT zine_id, user_id, sha256, is_referenced FROM zine_asset_files WHERE zine_id IN ids
      ), page AS MATERIALIZED (
        SELECT z.id, z.user_id,
          length(CAST(z.document AS BLOB)) + COALESCE(length(CAST(p.document AS BLOB)), 0)
            + COALESCE(z.cover_bytes, 0) + COALESCE(p.cover_bytes, 0)
            + COALESCE(p.og_image_bytes, 0) AS document_and_preview_bytes,
          (z.cover_key IS NOT NULL AND z.cover_bytes IS NULL)
            OR (p.cover_key IS NOT NULL AND p.cover_bytes IS NULL)
            OR (p.og_image_key IS NOT NULL AND p.og_image_bytes IS NULL) AS missingPreviewSize,
          z.owned_images_at IS NULL OR EXISTS (
            SELECT 1 FROM files f
            WHERE f.zine_id = z.id AND f.user_id = z.user_id AND f.is_referenced IS NULL
          ) AS legacy
        FROM zines z LEFT JOIN zine_publications p ON p.zine_id = z.id AND p.user_id = z.user_id
        WHERE z.id IN ids
      ), legacy_documents AS NOT MATERIALIZED (
        SELECT z.id, 'draft' AS version, z.document FROM zines z WHERE z.id IN (SELECT id FROM page WHERE legacy)
        UNION ALL
        SELECT c.id, 'publication', p.document FROM page c JOIN zine_publications p
          ON p.zine_id = c.id AND p.user_id = c.user_id WHERE c.legacy
      ), legacy_images AS (
        -- Like storedAssetIds, require a matching placement in the same version.
        -- Older asset tables can include removed images.
        SELECT d.id, d.version, 'asset://' || image.key AS src
        FROM legacy_documents d, json_each(d.document, '$.assets') image
        WHERE image.value ->> 'id' = image.key
        INTERSECT
        SELECT d.id, d.version, CASE
          WHEN e.value ->> 'type' = 'image' THEN e.value ->> 'src'
          WHEN e.value ->> 'type' IN ('rect', 'circle') THEN e.value ->> '$.fillImage.src'
        END
        FROM legacy_documents d, json_each(d.document, '$.pages') p, json_each(p.value, '$.elements') e
      ), images AS (
        SELECT c.id, f.sha256 FROM page c JOIN files f
          ON f.zine_id = c.id AND f.user_id = c.user_id WHERE f.is_referenced = 1
        UNION
        SELECT id, substr(src, length('asset://') + 1) FROM legacy_images
      )
      SELECT c.id, COUNT(a.id) AS imageCount, COALESCE(SUM(a.bytes), 0) AS imageBytes,
        c.document_and_preview_bytes + COALESCE(SUM(a.bytes), 0) AS totalBytes, c.missingPreviewSize
      FROM page c LEFT JOIN images i ON i.id = c.id
      LEFT JOIN zine_assets a ON a.user_id = c.user_id AND a.sha256 = i.sha256
      GROUP BY c.id`,
      [JSON.stringify(zines.map((zine) => zine.id))]
    )
    const storage = new Map(rows.map((row) => [row.id, row]))
    for (const zine of zines) zine.$extras.storage = storage.get(zine.id)
  }

  static findCreation(user: User, handoffKey: string, client?: TransactionClientContract) {
    const query = user.related('zines').query().where('handoffKey', handoffKey)
    if (client) query.useTransaction(client)
    return query.first()
  }

  assertVersion(expectedVersion: number, message?: string) {
    if (this.version === expectedVersion) return
    throw new ZineConflictException(this.version, this.updatedAt.toISO()!, message)
  }

  // A copy or publication must not restore images released while its cover was uploading.
  async assertCurrent(client: TransactionClientContract, message?: string) {
    const latest = await Zine.query({ client })
      .select('version', 'updatedAt')
      .where('userId', this.userId)
      .where('id', this.id)
      .firstOrFail()
    latest.assertVersion(this.version, message)
  }

  async legacyImageReferences(editor?: string, client?: TransactionClientContract) {
    if (this.ownedImagesAt) return []
    const publication = await ZinePublication.query({ client })
      .where('userId', this.userId)
      .where('zineId', this.id)
      .first()
    const reserved = editor
      ? await ZineAsset.query({ client })
          .join('zine_asset_reservations as r', 'r.asset_id', 'zine_assets.id')
          .where('zine_assets.user_id', this.userId)
          .where('r.editor', `${this.id}:${editor}`)
          .select('zine_assets.sha256')
      : []
    return [
      ...FanzineDocument.storedAssetIds(this.document),
      ...(publication?.document ? FanzineDocument.storedAssetIds(publication.document) : []),
      ...reserved.map((asset) => asset.sha256),
    ]
  }

  publishableDocument() {
    // Private font use does not authorize web delivery or redistribution.
    if (this.document.schemaVersion === 2)
      throw new InvalidZinePayloadException('Private fonts cannot be published')
    return this.document
  }

  isPublished(): boolean {
    return this.publication?.status === ZinePublicationStatus.ACTIVE
  }

  hasUnpublishedChanges(): boolean {
    return this.isPublished() && this.version > this.publication.publishedVersion
  }

  referencesAsset(sha256: string): boolean {
    return FanzineDocument.storedAssetIds(this.document).includes(sha256)
  }
}
