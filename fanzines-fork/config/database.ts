import env from '#start/env'
import { defineConfig } from '@adonisjs/lucid'

const dbConfig = defineConfig({
  connection: 'sqlite',

  connections: {
    sqlite: {
      client: 'better-sqlite3',

      connection: {
        filename: env.get('DB_DATABASE'),
      },

      // Keep bindings (including private font names and notices) out of reported SQL errors.
      ...{ compileSqlOnError: false },
      useNullAsDefault: true,

      pool: {
        afterCreate(
          conn: { pragma: (sql: string) => unknown },
          done: (err: unknown, conn: unknown) => void
        ) {
          try {
            // Set busy_timeout first so journal_mode = WAL waits on lock contention.
            conn.pragma('busy_timeout = 5000')
            conn.pragma('journal_mode = WAL')
            conn.pragma('synchronous = NORMAL')
            conn.pragma('foreign_keys = ON')
            done(null, conn)
          } catch (error) {
            done(error, conn)
          }
        },
      },

      migrations: {
        naturalSort: true,
        paths: ['database/migrations'],
      },

      schemaGeneration: {
        enabled: true,
        rulesPaths: ['./database/schema_rules.js'],
      },
    },
  },
})

export default dbConfig
