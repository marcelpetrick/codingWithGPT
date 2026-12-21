import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'zines'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.integer('user_id').unsigned().notNullable().references('users.id').onDelete('CASCADE')
      table.string('title', 200).notNullable().defaultTo('')
      table.string('format', 32).notNullable().defaultTo('mini-8')
      table.string('paper_size', 16).notNullable().defaultTo('a4')
      table.string('locale', 10).nullable()
      table.tinyint('schema_version').unsigned().notNullable().defaultTo(1)
      table.integer('version').unsigned().notNullable().defaultTo(1)
      table.text('document', 'longtext').notNullable()
      table.integer('element_count').unsigned().notNullable().defaultTo(0)
      table.tinyint('filled_page_count').unsigned().notNullable().defaultTo(0)
      table.string('cover_key', 255).nullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()

      table.index(['user_id', 'updated_at'], 'zines_user_updated_idx')
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
