import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import drive from '@adonisjs/drive/services/main'
import ZineAsset from '#models/zine_asset'
import { DEFAULT_ORPHAN_GRACE_HOURS } from '#values/zine_limits'

const PRUNE_BATCH_SIZE = 100

export default class PruneZineAssets extends BaseCommand {
  static commandName = 'zines:prune-assets'
  static description =
    'Delete unused images and interrupted font uploads older than the grace window'
  static options: CommandOptions = { startApp: true }

  @flags.number({
    description: 'Hours to keep newly uploaded unreferenced assets before pruning',
    default: DEFAULT_ORPHAN_GRACE_HOURS,
  })
  declare graceHours: number

  @flags.boolean({ description: 'Report orphaned assets without deleting them' })
  declare dryRun?: boolean

  @flags.boolean({ description: 'Emit machine-readable JSON summary to stdout' })
  declare json?: boolean

  async run() {
    const graceHours = Math.max(
      0,
      Number.isFinite(this.graceHours) ? this.graceHours : DEFAULT_ORPHAN_GRACE_HOURS
    )
    const now = DateTime.now()
    const cutoff = now.minus({ hours: graceHours })
    // A shorter file grace period must not cancel an in-flight editor's reservation.
    const reservationCutoff = now.minus({ hours: Math.max(graceHours, DEFAULT_ORPHAN_GRACE_HOURS) })
    const cutoffs = { cutoff: cutoff.toSQL()!, reservationCutoff: reservationCutoff.toSQL()! }
    let orphanCount = 0
    let deletedCount = 0
    let reclaimedBytes = 0
    let failedCount = 0

    if (this.dryRun) {
      // A concurrent cleanup can move pending uploads into the queue. Read one snapshot.
      await db.transaction(async (client) => {
        const totals = await ZineAsset.summarizeOrphansBefore(cutoffs, client)
        // The global dry run includes interrupted uploads from every account.
        const [pending] = await client
          .from('pending_font_uploads')
          .where('created_at', '<', cutoffs.reservationCutoff)
          .count('* as count')
          .sum('bytes as bytes')
        orphanCount = totals.count + Number(pending.count)
        reclaimedBytes = totals.totalBytes + Number(pending.bytes ?? 0)
      })
    } else {
      await this.#expireFontUploads(cutoffs.reservationCutoff)
      await ZineAsset.expireReservationsBefore(reservationCutoff)
      await ZineAsset.pruneOwnedFiles(cutoffs, PRUNE_BATCH_SIZE)
      for (
        let lastId: number | null = 0;
        (lastId = await ZineAsset.pruneBatch(cutoff, lastId, PRUNE_BATCH_SIZE));
      ) {}

      const disk = drive.use()
      for (let afterKey = ''; ;) {
        const batch = await ZineAsset.nextDeletionBatch(afterKey, PRUNE_BATCH_SIZE)
        if (!batch.length) break

        orphanCount += batch.length
        const completed: string[] = []
        for (const asset of batch) {
          afterKey = asset.storage_key
          try {
            if (await disk.exists(afterKey)) await disk.delete(afterKey)
            completed.push(afterKey)
            deletedCount += 1
            reclaimedBytes += Number(asset.bytes)
          } catch (error) {
            failedCount += 1
            this.logger.error(
              `Failed to delete asset ${afterKey}: ${error instanceof Error ? error.message : String(error)}`
            )
          }
        }
        await ZineAsset.completeDeletions(completed)
      }
    }

    const summary = {
      dryRun: this.dryRun === true,
      graceHours,
      orphanCount,
      deletedCount,
      reclaimedBytes,
      failedCount,
    }

    if (this.json) {
      this.logger.log(JSON.stringify(summary))
    } else if (this.dryRun) {
      this.logger.info(
        `Dry run: found ${summary.orphanCount} orphaned asset(s) (${summary.reclaimedBytes} bytes)`
      )
    } else {
      this.logger.success(
        `Pruned ${summary.deletedCount} orphaned asset(s) (${summary.reclaimedBytes} bytes)`
      )
      if (failedCount > 0) this.logger.error(`Failed to prune ${failedCount} asset(s)`)
    }
    if (failedCount > 0) this.exitCode = 1
  }

  async #expireFontUploads(cutoff: string) {
    while (true) {
      const claimed = await db.transaction(async (client) => {
        // Global cleanup claims the oldest pending keys across accounts. Delete first
        // so an upload cannot publish between the claim and the deletion queue insert.
        const files: { storage_key: string; bytes: number }[] = await client.rawQuery(
          `DELETE FROM pending_font_uploads WHERE rowid IN (
             SELECT rowid FROM pending_font_uploads WHERE created_at < ? ORDER BY created_at LIMIT ?
           ) RETURNING storage_key, bytes`,
          [cutoff, PRUNE_BATCH_SIZE]
        )
        if (files.length) await client.table('zine_asset_deletions').multiInsert(files)
        return files.length
      })
      if (claimed < PRUNE_BATCH_SIZE) return
    }
  }
}
