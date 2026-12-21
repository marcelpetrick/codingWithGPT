import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'zine_assets'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table
        .integer('user_id')
        .unsigned()
        .notNullable()
        .references('users.id')
        .onDelete('CASCADE')
        .index()
      table.string('sha256', 64).notNullable()
      table.string('storage_key', 255).notNullable()
      table.string('mime_type', 32).notNullable()
      table.integer('bytes').unsigned().notNullable()
      table.integer('natural_width').unsigned().nullable()
      table.integer('natural_height').unsigned().nullable()
      table.timestamp('created_at').notNullable()

      table.unique(['user_id', 'sha256'], { indexName: 'zine_assets_user_sha256_unique' })
      table.index(['created_at', 'id'], 'zine_assets_created_id_idx')
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
