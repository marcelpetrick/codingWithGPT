import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type Zine from '#models/zine'
import type FontPayload from '#font/font_payload'
import { FontFileSchema } from '#database/schema'

export default class FontFile extends FontFileSchema {
  static forZine(zine: Zine) {
    return FontFile.query()
      .join('zine_fonts as refs', 'refs.font_file_id', 'font_files.id')
      .where('refs.user_id', zine.userId)
      .where('refs.zine_id', zine.id)
      .where('font_files.user_id', zine.userId)
      .select('font_files.*')
  }

  static async copyReferences(source: Zine, copy: Zine, client: TransactionClientContract) {
    if (source.document.schemaVersion !== 2) return
    await client.rawQuery(
      `INSERT INTO zine_fonts (user_id, zine_id, font_file_id)
       SELECT user_id, ?, font_file_id FROM zine_fonts WHERE user_id = ? AND zine_id = ?`,
      [copy.id, copy.userId, source.id]
    )
  }

  static async claimForDocument(
    userId: number,
    verified: Map<string, string>,
    client: TransactionClientContract
  ) {
    // The preflight keys came only from this owner's session or library.
    // Recheck the exact keys before claiming any bytes or attaching a reference.
    const keys = [...verified.values()]
    const uploads = await client
      .from('zine_font_uploads as u')
      .join('pending_font_uploads as p', 'p.storage_key', 'u.storage_key')
      .where('user_id', userId)
      .whereIn('u.storage_key', keys)
      .select('u.*', 'p.bytes')
    if (uploads.length) {
      await client.rawQuery(
        `INSERT INTO font_files (user_id, sha256, storage_key, family, style, weight, bytes, created_at)
           SELECT u.user_id, u.sha256, u.storage_key, u.family, u.style, u.weight, p.bytes, p.created_at
           FROM zine_font_uploads u JOIN pending_font_uploads p ON p.storage_key = u.storage_key
           WHERE u.user_id = ? AND u.storage_key IN (SELECT value FROM json_each(?))
           ON CONFLICT (user_id, sha256) DO NOTHING`,
        [userId, JSON.stringify(keys)]
      )
      await client
        .from('pending_font_uploads')
        .whereIn(
          'storage_key',
          uploads.map((row) => row.storage_key)
        )
        .delete()
    }
    const uploaded = new Set(uploads.map((row) => row.sha256))
    const files = await FontFile.query({ client })
      .leftJoin('library_fonts as l', 'l.font_file_id', 'font_files.id')
      .leftJoin('font_packaging_confirmations as c', 'c.font_file_id', 'l.font_file_id')
      .where('font_files.user_id', userId)
      .whereIn('font_files.sha256', [...verified.keys()])
      .select('font_files.*', 'l.user_id as library_owner', 'c.notices')
    const byHash = new Map(files.map((file) => [file.sha256, file]))
    const discarded = []
    for (const upload of uploads) {
      if (upload.storage_key !== byHash.get(upload.sha256)?.storageKey) {
        discarded.push({ storage_key: upload.storage_key, bytes: upload.bytes })
      }
    }
    return { files, uploaded, discarded }
  }

  static async attachToZine(zine: Zine, added: number[], client: TransactionClientContract) {
    // Knex uses compound SELECTs on SQLite, limited to 500 terms.
    for (let offset = 0; offset < added.length; offset += 500) {
      await client.table('zine_fonts').multiInsert(
        added.slice(offset, offset + 500).map((id) => ({
          user_id: zine.userId,
          zine_id: zine.id,
          font_file_id: id,
        }))
      )
    }
  }

  static async detachFromZine(zine: Zine, removed: number[], client: TransactionClientContract) {
    const { userId } = zine
    await client
      .from('zine_fonts')
      .where({ user_id: userId, zine_id: zine.id })
      .whereIn('font_file_id', removed)
      .delete()
    return client.rawQuery(
      `DELETE FROM font_files WHERE user_id = ? AND id IN (SELECT value FROM json_each(?))
       AND NOT EXISTS (SELECT 1 FROM library_fonts WHERE font_file_id = font_files.id)
       AND NOT EXISTS (SELECT 1 FROM zine_fonts WHERE user_id = font_files.user_id AND font_file_id = font_files.id)
       RETURNING storage_key, bytes`,
      [userId, JSON.stringify(removed)]
    )
  }

  static async totalBytesForUser(userId: number, client?: TransactionClientContract) {
    const [row] = await FontFile.query({ client }).where('userId', userId).sum('bytes as total')
    return Number(row.$extras.total ?? 0)
  }

  static library(userId: number, familyOf?: number) {
    const fonts = FontFile.query().where('userId', userId)
    if (familyOf === undefined) {
      return fonts.whereExists((query) =>
        query
          .from('library_fonts')
          .whereColumn('font_file_id', 'font_files.id')
          .where('user_id', userId)
      )
    }
    const family = db
      .from('library_fonts')
      .select('family_key')
      .where('user_id', userId)
      .where('font_file_id', familyOf)
    return fonts.whereIn(
      'font_files.id',
      db
        .from('library_fonts')
        .select('font_file_id')
        .where('user_id', userId)
        .whereIn('family_key', family)
    )
  }

  static libraryFamilies(userId: number) {
    return FontFile.query()
      .from('library_font_families')
      .select('font_files.*')
      .join('font_files', 'library_font_families.font_file_id', 'font_files.id')
      .where('library_font_families.user_id', userId)
      .where('font_files.user_id', userId)
      .orderBy('library_font_families.family_key')
  }

  static libraryFontWithNotices(userId: number, id: number) {
    return FontFile.library(userId)
      .join(
        'font_packaging_confirmations as confirmation',
        'confirmation.font_file_id',
        'font_files.id'
      )
      .select('font_files.*', 'confirmation.notices')
      .where('font_files.id', id)
      .firstOrFail()
  }

  static async libraryMatch(userId: number, font: FontPayload, client: TransactionClientContract) {
    const owned = await FontFile.query({ client })
      .leftJoin('library_fonts as l', 'l.font_file_id', 'font_files.id')
      .where('font_files.user_id', userId)
      .where('font_files.sha256', font.sha256)
      .select('font_files.*', 'l.user_id as library_owner')
      .first()
    // Older releases could enroll this exact file under a lone typographic name.
    // Its existing membership takes precedence over today's preferred name pair.
    if (owned && owned.$extras.library_owner === userId) return { owned, styleFileId: owned.id }

    const style = await client
      .from('library_fonts')
      .where('user_id', userId)
      .where('family_key', font.familyKey())
      .where('style_key', font.styleKey())
      .first()
    return { owned, styleFileId: style?.font_file_id }
  }

  static async hasOtherFamily(
    userId: number,
    familyKey: string,
    client: TransactionClientContract
  ) {
    const other = await client
      .from('library_fonts')
      .where('user_id', userId)
      .whereNot('family_key', familyKey)
      .first()
    return !!other
  }

  static createForUser(
    userId: number,
    font: FontPayload,
    storageKey: string,
    client: TransactionClientContract
  ) {
    const { family, style, weight, sha256 } = font
    return FontFile.create(
      { family, style, weight, sha256, userId, bytes: font.bytes.length, storageKey },
      { client }
    )
  }

  async addToLibrary(
    font: FontPayload,
    notices: string | undefined,
    client: TransactionClientContract
  ) {
    // The membership insert also updates the family directory in this transaction.
    await client.table('library_fonts').insert({
      user_id: this.userId,
      font_file_id: this.id,
      family_key: font.familyKey(),
      style_key: font.styleKey(),
    })
    await client
      .table('font_packaging_confirmations')
      .insert({
        font_file_id: this.id,
        notices: notices ?? null,
        confirmed_at: DateTime.now().toSQL(),
      })
      .onConflict('font_file_id')
      .ignore()
  }
}
