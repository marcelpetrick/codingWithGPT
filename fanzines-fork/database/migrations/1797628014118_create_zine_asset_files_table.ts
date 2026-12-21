import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'zine_asset_files'

  async up() {
    this.schema.alterTable('zines', (table) => {
      // Switch both versions together only after all of this fanzine's files are verified.
      table.timestamp('owned_images_at').nullable()
    })

    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      // Keep the key for the normal pruning pass, including any live reservations.
      table.integer('zine_id').unsigned().nullable().references('zines.id').onDelete('SET NULL')
      table.integer('user_id').unsigned().notNullable()
      table.string('sha256', 64).notNullable()
      table.string('storage_key', 255).notNullable().unique()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()

      // The existing account asset still holds the metadata, original and single charge.
      table
        .foreign(['user_id', 'sha256'])
        .references(['user_id', 'sha256'])
        .inTable('zine_assets')
        .onDelete('CASCADE')
      table.unique(['zine_id', 'sha256'])
      table.index(['user_id', 'sha256'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
    this.schema.alterTable('zines', (table) => {
      table.dropColumn('owned_images_at')
    })
  }
}
