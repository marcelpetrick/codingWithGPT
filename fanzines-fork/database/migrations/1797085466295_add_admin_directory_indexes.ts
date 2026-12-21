import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('users', (table) => {
      table.index(['created_at', 'id'], 'users_created_id_idx')
    })
    this.schema.alterTable('zines', (table) => {
      table.index(['updated_at', 'id'], 'zines_updated_id_idx')
    })

    // SQLite's default LIKE can use a prefix range only with NOCASE collation.
    this.schema.raw('CREATE INDEX users_name_nocase_idx ON users (full_name COLLATE NOCASE)')
    this.schema.raw('CREATE INDEX users_email_nocase_idx ON users (email COLLATE NOCASE)')
    this.schema.raw('CREATE INDEX zines_title_nocase_idx ON zines (title COLLATE NOCASE)')
  }

  async down() {
    this.schema.alterTable('zines', (table) => {
      table.dropIndex(['title'], 'zines_title_nocase_idx')
      table.dropIndex(['updated_at', 'id'], 'zines_updated_id_idx')
    })
    this.schema.alterTable('users', (table) => {
      table.dropIndex(['email'], 'users_email_nocase_idx')
      table.dropIndex(['full_name'], 'users_name_nocase_idx')
      table.dropIndex(['created_at', 'id'], 'users_created_id_idx')
    })
  }
}
