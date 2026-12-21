#!/bin/sh
set -eu

# An empty volume must never silently replace the production database.
# Only an explicit opt-out lets a new preview initialize its own database.
case "${REQUIRE_EXISTING_DB:-true}" in
  false|0) ;;
  *)
    if [ ! -f "$DB_DATABASE" ] || [ ! -s "$DB_DATABASE" ]; then
      echo "Existing SQLite database missing or empty at $DB_DATABASE. Check the /data mount." >&2
      exit 1
    fi
    # A rolling replacement cannot drain the old SQLite writers. Run the
    # one-off index build separately, before starting this release.
    node --input-type=module <<'JS'
import { DatabaseSync } from 'node:sqlite'

const db = new DatabaseSync(process.env.DB_DATABASE, { readOnly: true })
const migration = 'database/migrations/1797817661563_create_zine_fonts_table'
if (db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'zines'").get()
    && !db.prepare('SELECT 1 FROM adonis_schema WHERE name = ?').get(migration)
    && db.prepare('SELECT 1 FROM zines LIMIT 1').get()) {
  console.error('Cloud font index pending. Pause writes and run node ace.js migration:run --force from the new image before rolling out.')
  process.exitCode = 1
}
db.close()
JS
    ;;
esac

node ace.js migration:run --force
# The first release without browser writes sets one timestamp on the persistent
# database volume. A restart, rebuild or second container must not extend it.
marker="${DB_DATABASE}.browser-drafts-stopped-at"
if [ ! -f "$marker" ]; then
  candidate="$(mktemp "$marker.XXXXXX")"
  date +%s > "$candidate"
  ln "$candidate" "$marker" || test -f "$marker"
  rm "$candidate"
fi
BROWSER_DRAFTS_STOPPED_AT="$(cat "$marker")"
export BROWSER_DRAFTS_STOPPED_AT
exec node bin/server.js
