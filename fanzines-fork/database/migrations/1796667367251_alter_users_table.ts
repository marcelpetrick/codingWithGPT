import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    const hasPassword = await this.schema.hasColumn(this.tableName, 'password')
    if (!hasPassword) {
      return
    }

    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('password')
    })
  }

  async down() {
    const hasPassword = await this.schema.hasColumn(this.tableName, 'password')
    if (hasPassword) {
      return
    }

    this.schema.alterTable(this.tableName, (table) => {
      table.string('password').nullable()
    })
  }
}
