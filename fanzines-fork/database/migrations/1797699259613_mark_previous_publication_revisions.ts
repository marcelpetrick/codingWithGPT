import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'zine_publications'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.integer('previous_version_revision').nullable()
    })

    // Only private snapshots already retained at rollout qualify. Older restorations
    // cleared all moderation fields. Later restorations advance the revision.
    this.defer(async (db) => {
      await db
        .from(this.tableName)
        .where('status', 2) // Unpublished
        .whereNotNull('document')
        .whereNull('moderated_at')
        .whereNull('moderated_by_user_id')
        .whereNull('moderation_reason')
        .update({ previous_version_revision: db.raw('revision') })
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('previous_version_revision')
    })
  }
}
