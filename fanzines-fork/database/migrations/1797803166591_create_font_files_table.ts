import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'font_files'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.integer('user_id').unsigned().notNullable().references('users.id').onDelete('CASCADE')
      table.string('sha256', 64).notNullable()
      table.string('storage_key').notNullable().unique()
      table.integer('bytes').notNullable()
      table.string('family').notNullable()
      table.string('style').notNullable()
      table.integer('weight').notNullable()
      table.timestamp('created_at').notNullable()
      table.unique(['user_id', 'sha256'])
      table.unique(['user_id', 'id'])
    })

    // Uncommitted Drive objects are never charged or served. The normal asset
    // cleanup can recover the key even if the request process is interrupted.
    this.schema.createTable('pending_font_uploads', (table) => {
      table.string('storage_key').primary()
      table.integer('bytes').notNullable()
      table.timestamp('created_at').notNullable().index()
    })

    this.schema.createTable('library_fonts', (table) => {
      table.integer('user_id').unsigned().notNullable()
      table.integer('font_file_id').unsigned().primary()
      table
        .foreign(['user_id', 'font_file_id'])
        .references(['user_id', 'id'])
        .inTable('font_files')
        .onDelete('CASCADE')
      table.string('family_key').notNullable()
      table.string('style_key').notNullable()
      table.unique(['user_id', 'family_key', 'style_key'])
    })

    // Each file belongs to exactly one creator. Membership can change independently.
    this.schema.createTable('font_packaging_confirmations', (table) => {
      table
        .integer('font_file_id')
        .unsigned()
        .primary()
        .references('font_files.id')
        .onDelete('CASCADE')
      table.text('notices').nullable()
      table.timestamp('confirmed_at').notNullable()
    })
  }

  async down() {
    this.schema.dropTable('font_packaging_confirmations')
    this.schema.dropTable('library_fonts')
    this.schema.dropTable('pending_font_uploads')
    this.schema.dropTable(this.tableName)
  }
}
