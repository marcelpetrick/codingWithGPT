import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'social_identities'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.integer('user_id').notNullable().unsigned().references('users.id').onDelete('CASCADE')
      table.string('provider').notNullable()
      table.string('provider_user_id').notNullable()
      table.string('email').nullable()
      table.boolean('email_verified').notNullable().defaultTo(false)
      table.string('avatar_url').nullable()
      table.string('nickname').nullable()
      table.string('name').nullable()
      table.text('meta').nullable()
      table.timestamp('created_at', { precision: 6, useTz: true }).notNullable()
      table.timestamp('updated_at', { precision: 6, useTz: true }).notNullable()
      table.unique(['provider', 'provider_user_id'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
