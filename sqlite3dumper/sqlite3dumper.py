# Dumps the columns "id" and "fallback_name" of the table "bora_recipe" from a SQLite3 database.
# This is not a general dumper: to export other data, edit dump_data().
#
# Usage: python sqlite3dumper.py in=database.sqlite [out=outfile.txt]
# Without "out" the result goes to stdout.

import os
import sqlite3
import sys
from pathlib import Path


class SQLite3Dumper:

    def __init__(self, db_path, output=None):
        self.db_path = db_path
        self.output = output

    def dump_data(self):
        table_name = "bora_recipe"
        selected_columns = ["id",
                            "fallback_name",
                            #"fallback_info",
                            ]

        if not os.path.isfile(self.db_path):
            raise FileNotFoundError(f"Database not found: {self.db_path}")
        if self.output and os.path.exists(self.output) and os.path.samefile(self.db_path, self.output):
            raise ValueError("The output file must not be the database file.")

        con = sqlite3.connect(Path(self.db_path).resolve().as_uri() + "?mode=ro", uri=True)
        cur = con.cursor()

        dump_string = f"Table: {table_name}\n"
        dump_string += ", ".join(selected_columns) + "\n"
        dump_string += "-" * len(", ".join(selected_columns)) + "\n"

        cur.execute(f"SELECT {', '.join(selected_columns)} FROM {table_name}")
        rows = cur.fetchall()
        for row in rows:
            dump_string += ", ".join([str(item) for item in row]) + "\n"

        con.close()

        if self.output:
            with open(self.output, 'w') as f:
                f.write(dump_string)
        else:
            print(dump_string)


if __name__ == '__main__':
    args = {}
    try:
        for arg in sys.argv[1:]:
            key, separator, value = arg.partition('=')
            if not separator or key not in ('in', 'out'):
                raise ValueError(f'Invalid argument "{arg}". Usage: sqlite3dumper.py in=DB [out=FILE]')
            args[key] = value

        if 'in' not in args:
            raise ValueError('Database path not specified. Use "in" to specify the path.')

        output = args.get('out')
        dumper = SQLite3Dumper(args['in'], output)
        dumper.dump_data()

    except Exception as e:
        print(f"Error: {e}", file=sys.stderr)
        sys.exit(1)

# usage:
# python sqlite3dumper.py in=recipebook.sqlite out=descriptionDump.txt

# dump with bash - but too much:
# sqlite3 recipebook.sqlite  .dump > dump.sql.txt
