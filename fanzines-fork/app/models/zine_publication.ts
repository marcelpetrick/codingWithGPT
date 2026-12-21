import { belongsTo, column, scope } from '@adonisjs/lucid/orm'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type { Infer } from '@vinejs/vine/types'
import type { moderateZineValidator } from '#validators/zine_moderation'
import type { unpublishZineValidator } from '#validators/zine_publication'
import PublicationConflictException from '#exceptions/publication_conflict_exception'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import { ZinePublicationSchema } from '#database/schema'
import FanzineDocument from '#fanzine/fanzine_document'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import User from '#models/user'
import Zine from '#models/zine'
import { ZinePublicationStatus } from '#values/zine_publication_status'
import { ZineVisibility } from '#values/zine_visibility'
import type { ZineDocumentV1 } from '../../types/fanzine.js'

export default class ZinePublication extends ZinePublicationSchema {
  @column(FanzineDocument.columnCodec)
  declare document: ZineDocumentV1 | null

  @column({
    consume: (value: unknown): boolean => Boolean(value),
  })
  declare allowDownloadFanzine: boolean

  @belongsTo(() => Zine)
  declare zine: BelongsTo<typeof Zine>

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>

  static withSnapshot = scope((query) => query.whereNotNull('document'))

  hasSnapshot(): boolean {
    return Boolean(this.document)
  }

  isPubliclyReadable(): boolean {
    return this.status === ZinePublicationStatus.ACTIVE && this.hasSnapshot()
  }

  removalTarget(): 'live' | 'previous' | null {
    if (this.isPubliclyReadable()) return 'live'
    if (
      this.status === ZinePublicationStatus.UNPUBLISHED &&
      this.hasSnapshot() &&
      this.previousVersionRevision === this.revision
    )
      return 'previous'
    return null
  }

  snapshotOnlyImages(zine: Zine) {
    return Object.keys(this.document?.assets ?? {}).filter(
      (hash) => !Object.hasOwn(zine.document.assets, hash)
    )
  }

  async removeSnapshot(
    this: ZinePublication,
    { expectedRevision, target = 'live' }: Infer<typeof unpublishZineValidator>,
    trx: TransactionClientContract
  ) {
    if (this.revision !== expectedRevision || this.removalTarget() !== target) {
      throw new PublicationConflictException()
    }

    const changes = {
      status: ZinePublicationStatus.UNPUBLISHED,
      revision: expectedRevision + 1,
      document: null,
      coverKey: null,
      coverBytes: null,
      ogImageKey: null,
      ogImageBytes: null,
      updatedAt: DateTime.now(),
    }
    const [affected] = await ZinePublication.query({ client: trx })
      .where('userId', this.userId)
      .where('zineId', this.zineId)
      .where('id', this.id)
      .where('revision', expectedRevision)
      .where('status', this.status)
      .withScopes((scopes) => scopes.withSnapshot())
      .update({ ...changes, updatedAt: changes.updatedAt.toSQL() })
    if (!affected) throw new PublicationConflictException()

    this.merge(changes)
  }

  async moderate(moderator: User, payload: Infer<typeof moderateZineValidator>) {
    const takingDown = payload.action === 'take_down'
    // Invalidate reviews made before a takedown, including after restoration.
    const now = DateTime.now().toSQL()
    const [affected] = await ZinePublication.query()
      .where('id', this.id)
      .where('userId', this.userId)
      .where('revision', this.revision)
      .withScopes((scopes) => scopes.withSnapshot())
      .update({
        status: takingDown ? ZinePublicationStatus.TAKEN_DOWN : ZinePublicationStatus.UNPUBLISHED,
        moderatedAt: takingDown ? now : null,
        moderatedByUserId: takingDown ? moderator.id : null,
        moderationReason: takingDown ? (payload.reason ?? null) : null,
        revision: db.raw('revision + 1'),
        updatedAt: now,
      })
    if (!affected) throw new PublicationConflictException()
  }

  isTakenDown(): boolean {
    return this.status === ZinePublicationStatus.TAKEN_DOWN
  }

  isIndexable(): boolean {
    return this.isPubliclyReadable() && this.visibility === ZineVisibility.PUBLIC
  }

  referencesAsset(sha256: string): boolean {
    return this.document !== null && FanzineDocument.storedAssetIds(this.document).includes(sha256)
  }
}
