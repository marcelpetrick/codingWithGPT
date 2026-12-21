import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'zine_asset_file_reservations'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      // A replacement may need the outgoing image's space until the versioned save.
      table.boolean('is_staged').notNullable().defaultTo(false)
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('is_staged')
    })
  }
}
