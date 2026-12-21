import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'zine_assets'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      // Existing uploads stay charged until a known last reference is removed or pruning runs.
      table.timestamp('released_at').nullable()
    })
    this.schema.createTable('zine_asset_reservations', (table) => {
      table.increments('id')
      table
        .integer('asset_id')
        .unsigned()
        .notNullable()
        .references('zine_assets.id')
        .onDelete('CASCADE')
      table.string('editor', 36).notNullable()
      table.timestamp('created_at').notNullable().index()
      table.unique(['asset_id', 'editor'])
    })
    this.schema.createTable('zine_asset_deletions', (table) => {
      table.string('storage_key', 255).primary()
      table.integer('bytes').unsigned().notNullable()
    })
  }

  async down() {
    this.schema.dropTable('zine_asset_deletions')
    this.schema.dropTable('zine_asset_reservations')
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('released_at')
    })
  }
}
