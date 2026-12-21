import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'zine_fonts'

  async up() {
    this.schema.alterTable('zines', (table) => {
      table.unique(['user_id', 'id'])
    })
    // Pruning a pending Drive object also invalidates its upload session.
    this.schema.createTable('zine_font_uploads', (table) => {
      table
        .string('storage_key')
        .notNullable()
        .primary()
        .references('pending_font_uploads.storage_key')
        .onDelete('CASCADE')
      table.integer('user_id').unsigned().notNullable().references('users.id').onDelete('CASCADE')
      table.string('session').notNullable()
      table.string('sha256', 64).notNullable()
      table.string('family').notNullable()
      table.string('style').notNullable()
      table.integer('weight').notNullable()
      table.unique(['user_id', 'session', 'sha256'])
    })
    this.schema.createTable(this.tableName, (table) => {
      table.integer('user_id').unsigned().notNullable()
      table.integer('zine_id').unsigned().notNullable()
      table.integer('font_file_id').unsigned().notNullable()
      table.primary(['user_id', 'zine_id', 'font_file_id'])
      table.index(['user_id', 'font_file_id'])
      table
        .foreign(['user_id', 'zine_id'])
        .references(['user_id', 'id'])
        .inTable('zines')
        .onDelete('CASCADE')
      table
        .foreign(['user_id', 'font_file_id'])
        .references(['user_id', 'id'])
        .inTable('font_files')
        .onDelete('RESTRICT')
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
    this.schema.dropTable('zine_font_uploads')
    this.schema.alterTable('zines', (table) => {
      table.dropUnique(['user_id', 'id'])
    })
  }
}
