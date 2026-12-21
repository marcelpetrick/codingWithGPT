import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'zines'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('handoff_key', 36).nullable()
      table.unique(['user_id', 'handoff_key'], { indexName: 'zines_user_id_handoff_key_unique' })
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropUnique(['user_id', 'handoff_key'], 'zines_user_id_handoff_key_unique')
      table.dropColumn('handoff_key')
    })
  }
}
