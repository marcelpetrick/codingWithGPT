import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'billing_webhook_events'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.string('provider', 32).notNullable()
      table.string('provider_event_id', 128).notNullable()
      table.string('event_type', 128).notNullable()
      table.timestamp('processed_at').notNullable()
      table.timestamp('created_at').notNullable()

      table.unique(['provider', 'provider_event_id'], {
        indexName: 'billing_webhook_events_provider_event_unique',
      })
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
