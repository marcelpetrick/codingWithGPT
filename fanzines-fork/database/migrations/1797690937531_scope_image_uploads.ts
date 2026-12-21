import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'zine_asset_files'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('creation_key', 36).nullable()
      // Null identifies files staged before independent accounting. They retain
      // the original account charge until the library migration.
      table.boolean('is_referenced').nullable()
    })
    // Existing files have no creation key. Keep them out of the index.
    this.schema.raw(`CREATE UNIQUE INDEX zine_asset_creation_unique
      ON zine_asset_files(user_id, creation_key, sha256) WHERE creation_key IS NOT NULL`)
    this.schema.createTable('zine_asset_file_reservations', (table) => {
      table.increments('id')
      table
        .integer('file_id')
        .unsigned()
        .notNullable()
        .references('zine_asset_files.id')
        .onDelete('CASCADE')
      table.string('editor', 36).notNullable()
      table.timestamp('created_at').notNullable().index()
      table.unique(['file_id', 'editor'])
    })
  }

  async down() {
    this.schema.dropTable('zine_asset_file_reservations')
    this.schema.raw('DROP INDEX zine_asset_creation_unique')
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('is_referenced')
      table.dropColumn('creation_key')
    })
  }
}
