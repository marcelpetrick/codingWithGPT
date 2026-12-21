import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'zine_assets'

  async up() {
    // flow-allow migrations.md: Knex setNullable rebuilds this SQLite table, cascading deletes to every owned image.
    this.schema.raw('ALTER TABLE zine_assets ALTER COLUMN storage_key DROP NOT NULL')
  }

  async down() {
    // flow-allow migrations.md: SQLite refuses rollback once originals are retired. Never invent keys for missing objects.
    this.schema.raw('ALTER TABLE zine_assets ALTER COLUMN storage_key SET NOT NULL')
  }
}
