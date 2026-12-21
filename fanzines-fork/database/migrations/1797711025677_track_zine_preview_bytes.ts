import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'zines'

  async up() {
    // Older previews have no recorded size. Reserve their file limit until replaced.
    this.schema.alterTable(this.tableName, (table) => {
      table.integer('cover_bytes').unsigned().nullable()
    })
    this.schema.alterTable('zine_publications', (table) => {
      table.integer('cover_bytes').unsigned().nullable()
      table.integer('og_image_bytes').unsigned().nullable()
    })
  }

  async down() {
    this.schema.alterTable('zine_publications', (table) => {
      table.dropColumns('cover_bytes', 'og_image_bytes')
    })
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('cover_bytes')
    })
  }
}
