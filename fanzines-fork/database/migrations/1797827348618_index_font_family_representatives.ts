import { BaseSchema } from '@adonisjs/lucid/schema'

// flow-allow migrations.md: replace this unmerged migration's blocking index build before it reaches main. The next migration also upgrades previews that ran the original version.
export default class CreateLibraryFontFamilies extends BaseSchema {
  protected tableName = 'library_font_families'

  async up() {
    // Build the directory index while empty, without scanning library_fonts.
    this.schema.createTable(this.tableName, (table) => {
      table.integer('user_id').unsigned().notNullable()
      table.string('family_key').notNullable()
      table
        .integer('font_file_id')
        .unsigned()
        .primary()
        .references('library_fonts.font_file_id')
        .onDelete('CASCADE')
      table
        .foreign(['user_id', 'font_file_id'])
        .references(['user_id', 'id'])
        .inTable('font_files')
        .onDelete('CASCADE')
      table.unique(['user_id', 'family_key'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
