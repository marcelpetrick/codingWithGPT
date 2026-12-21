import { BaseSchema } from '@adonisjs/lucid/schema'
import CreateLibraryFontFamilies from './1797827348618_index_font_family_representatives.js'

export default class extends BaseSchema {
  // Each batch must commit independently so other SQLite writers can proceed.
  static disableTransactions = true

  async up() {
    // Earlier previews recorded the preceding migration with a per-face flag.
    if (!(await this.schema.hasTable('library_font_families'))) {
      this.defer(async (db) => {
        await db.transaction(async (trx) => {
          await new CreateLibraryFontFamilies(trx, this.file).execUp()
        })
      })
    }

    // Keep the highest file ID, including on retries after an interrupted rollout.
    const newest = `ON CONFLICT (user_id, family_key) DO UPDATE SET font_file_id = excluded.font_file_id
      WHERE excluded.font_file_id > library_font_families.font_file_id`

    // Old and new clients insert the same membership. Install this before copying
    // existing rows so an upload during the backfill wins over older styles.
    this.schema.raw(`CREATE TRIGGER IF NOT EXISTS library_font_family_insert
      AFTER INSERT ON library_fonts
      BEGIN
        INSERT INTO library_font_families (user_id, family_key, font_file_id)
        VALUES (NEW.user_id, NEW.family_key, NEW.font_file_id)
        ${newest};
      END`)

    // Cover every owner's library, newest first to avoid rewriting the same family.
    this.defer(async (db) => {
      let before: number | undefined
      while (true) {
        const batch = db
          .from('library_fonts')
          .select('font_file_id')
          .orderBy('font_file_id', 'desc')
          .limit(500)
        if (before !== undefined) batch.where('font_file_id', '<', before)
        const rows = await batch
        if (!rows.length) return
        before = rows.at(-1)!.font_file_id
        await db.rawQuery(
          `INSERT INTO library_font_families (user_id, family_key, font_file_id)
           SELECT user_id, family_key, MAX(font_file_id) FROM library_fonts
           WHERE font_file_id BETWEEN ? AND ? GROUP BY user_id, family_key
           ${newest}`,
          [before, rows[0].font_file_id]
        )
      }
    })
  }

  async down() {
    this.schema.raw('DROP TRIGGER IF EXISTS library_font_family_insert')
  }
}
