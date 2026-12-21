import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'user_entitlements'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.timestamp('last_webhook_event_at').nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('last_webhook_event_at')
    })
  }
}
