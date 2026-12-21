import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'zine_publications'

  async up() {
    // flow-allow migrations.md: Knex setNullable rebuilds the entire SQLite table, including every saved snapshot.
    this.schema.raw('ALTER TABLE zine_publications ALTER COLUMN document DROP NOT NULL')
  }

  async down() {
    // flow-allow migrations.md: refuse rollback if it would require inventing discarded pages or deleting saved addresses.
    this.schema.raw('ALTER TABLE zine_publications ALTER COLUMN document SET NOT NULL')
  }
}
