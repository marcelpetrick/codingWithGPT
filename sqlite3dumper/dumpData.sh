#!/bin/bash
# Usage: bash dumpData.sh <database> <output file>
# Writes the schema, then the TEXT columns of each table.

set -euo pipefail

if [ "$#" -ne 2 ]; then
    echo "Usage: bash dumpData.sh <database> <output file>" >&2
    exit 1
fi

DB_PATH="$1"
OUTPUT_PATH="$2"

if [ ! -f "$DB_PATH" ]; then
    echo "Error: database not found: $DB_PATH" >&2
    exit 1
fi
if [ "$DB_PATH" -ef "$OUTPUT_PATH" ]; then
    echo "Error: the output file must not be the database file." >&2
    exit 1
fi

query() {
    sqlite3 -readonly "$DB_PATH" "$1"
}

# Dump the schema first
query .schema > "$OUTPUT_PATH"

# Loop through each table and export the TEXT columns
TABLES=$(query "SELECT name FROM sqlite_master WHERE type='table';")

# A table that cannot be read must not stop the export of the other tables
status=0
while IFS= read -r TABLE; do
    [ -n "$TABLE" ] || continue
    NAME_LITERAL=${TABLE//\'/\'\'}
    NAME_IDENTIFIER=${TABLE//\"/\"\"}
    if ! TEXT_COLUMNS=$(query "SELECT group_concat('\"' || replace(name, '\"', '\"\"') || '\"', ',') FROM pragma_table_info('$NAME_LITERAL') WHERE upper(type) = 'TEXT';"); then
        echo "Error: cannot read table: $TABLE" >&2
        status=1
        continue
    fi

    if [ -n "$TEXT_COLUMNS" ]; then
        printf '\n-- Data for table %s\n' "$TABLE" >> "$OUTPUT_PATH"
        if ! query "SELECT $TEXT_COLUMNS FROM \"$NAME_IDENTIFIER\";" >> "$OUTPUT_PATH"; then
            echo "Error: cannot read table: $TABLE" >&2
            status=1
        fi
    fi
done <<< "$TABLES"

exit "$status"
