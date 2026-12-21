import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'zine_publications'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table
        .integer('zine_id')
        .unsigned()
        .notNullable()
        .unique()
        .references('zines.id')
        .onDelete('CASCADE')
      table
        .integer('user_id')
        .unsigned()
        .notNullable()
        .references('users.id')
        .onDelete('CASCADE')
        .index()
      table.string('public_id', 24).notNullable().unique()
      table.tinyint('status').unsigned().notNullable().defaultTo(1)
      table.tinyint('visibility').unsigned().notNullable().defaultTo(1)
      table.integer('published_version').unsigned().notNullable()
      table.string('title', 200).notNullable().defaultTo('')
      table.string('description', 300).nullable()
      table.string('author_name', 120).nullable()
      table.string('locale', 10).nullable()
      table.boolean('allow_download_fanzine').notNullable().defaultTo(false)
      table.text('document', 'longtext').notNullable()
      table.string('cover_key', 255).nullable()
      table.string('og_image_key', 255).nullable()
      table.timestamp('published_at').notNullable()
      table.timestamp('moderated_at').nullable()
      table
        .integer('moderated_by_user_id')
        .unsigned()
        .nullable()
        .references('users.id')
        .onDelete('SET NULL')
      table.string('moderation_reason', 500).nullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()

      table.index(['status', 'published_at'], 'zine_publications_status_published_idx')
      table.index(['published_at'], 'zine_publications_published_at_idx')
    })

    this.schema.raw(
      'CREATE INDEX zine_publications_title_nocase_idx ON zine_publications (title COLLATE NOCASE)'
    )
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
