# SQLite3 dumper

Two small scripts export text from a SQLite database into a text file and leave out BLOB data.
| File | What it exports |
| --- | --- |
| `sqlite3dumper.py` | The columns `id` and `fallback_name` of one hard-coded recipe table |
| `dumpData.sh` | The schema, then the `TEXT` columns of each table |
| `prompt.txt` | A prompt template that asks for three recipe IDs; put the dump at `<insert>` |

## Python script

Requirements: Python 3, standard library only.

```sh
python sqlite3dumper.py in=recipebook.sqlite out=descriptionDump.txt
```

- `in=`: path of the database. It is necessary.
- `out=`: path of the output file. Without it, the script prints to the terminal.

To export other data, edit `table_name` and `selected_columns` in `dump_data`.

## Shell script

Requirements: `bash`, `awk` and the `sqlite3` command line tool.

```sh
bash dumpData.sh recipebook.sqlite dump.txt
```

The two arguments are the database path and the output path.

## Known limits

- The database `recipebook.sqlite` is not in the repository. Use your own database.
- The Python script is not a general dumper. It reads only the table and columns in the code.
- An argument without `=`, or with two of them, stops the Python script with a traceback.
- A wrong `in=` path makes SQLite create an empty database file at that path.
- `dumpData.sh` skips columns with other types, for example `VARCHAR` or `JSON`.
- `dumpData.sh` fails on table names with spaces.
- Both scripts overwrite an existing output file.
