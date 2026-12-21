import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import drive from '@adonisjs/drive/services/main'
import db from '@adonisjs/lucid/services/db'

export default class BackfillZinePreviewSizes extends BaseCommand {
  static commandName = 'zines:backfill-preview-sizes'
  static description = 'Measure older covers and social previews with missing byte counts'
  static options: CommandOptions = { startApp: true }

  @flags.boolean({ description: 'Save the measured sizes for previews that are still current' })
  declare apply?: boolean

  async run() {
    const disk = drive.use()
    const totals = { measured: 0, bytes: 0, updated: 0, changed: 0, failed: 0 }
    const previews = [
      ['zines', 'cover_key', 'cover_bytes'],
      ['zine_publications', 'cover_key', 'cover_bytes'],
      ['zine_publications', 'og_image_key', 'og_image_bytes'],
    ] as const

    for (const [table, keyColumn, sizeColumn] of previews) {
      let afterId = 0
      while (true) {
        // Global maintenance across owners. Keep documents and already measured previews out.
        const rows = await db
          .from(table)
          .select('id', 'user_id', `${keyColumn} as key`)
          .whereNotNull(keyColumn)
          .whereNull(sizeColumn)
          .where('id', '>', afterId)
          .orderBy('id')
          .limit(100)
        if (!rows.length) break

        for (const row of rows) {
          afterId = row.id
          let bytes: number
          try {
            const metadata = await disk.getMetaData(row.key)
            bytes = metadata.contentLength
          } catch (error) {
            totals.failed++
            this.logger.error(
              JSON.stringify({ table, id: row.id, key: row.key, error: String(error) })
            )
            continue
          }
          totals.measured++
          totals.bytes += bytes
          if (!this.apply) continue

          // A save or unpublish may have replaced this key during the metadata request.
          const updated = await db
            .from(table)
            .where('id', row.id)
            .where('user_id', row.user_id)
            .where(keyColumn, row.key)
            .whereNull(sizeColumn)
            .update({ [sizeColumn]: bytes })
          if (Number(updated) === 1) totals.updated++
          else totals.changed++
        }
      }
    }

    this.logger.log(JSON.stringify(totals))
    if (totals.failed) this.exitCode = 1
  }
}
