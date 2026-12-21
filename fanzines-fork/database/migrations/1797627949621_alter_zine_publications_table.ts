import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'zine_publications'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.integer('revision').notNullable().defaultTo(1)
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('revision')
    })
  }
}
