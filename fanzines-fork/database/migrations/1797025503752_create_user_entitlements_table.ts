import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'user_entitlements'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table
        .integer('user_id')
        .unsigned()
        .notNullable()
        .unique()
        .references('users.id')
        .onDelete('CASCADE')
      table.tinyint('plan').unsigned().notNullable().defaultTo(1)
      table.tinyint('billing_kind').unsigned().nullable()
      table.tinyint('status').unsigned().notNullable().defaultTo(1)
      table.string('provider', 32).nullable()
      table.string('provider_customer_id', 128).nullable().index()
      table.string('provider_subscription_id', 128).nullable().unique()
      table.string('provider_order_id', 128).nullable().unique()
      table.timestamp('current_period_end').nullable()
      table.boolean('cancel_at_period_end').notNullable().defaultTo(false)
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
