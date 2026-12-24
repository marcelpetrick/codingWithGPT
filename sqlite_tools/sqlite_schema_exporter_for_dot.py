import sqlite3
import os
import sys
import argparse


def quote(identifier):
    """Quote a name for SQL."""
    return '"' + identifier.replace('"', '""') + '"'


def dot_quote(text):
    """Quote a name for DOT."""
    return '"' + text.replace('\\', '\\\\').replace('"', '\\"') + '"'


def get_table_list(conn):
    cursor = conn.cursor()
    cursor.execute("SELECT name FROM sqlite_master WHERE type='table';")
    tables = cursor.fetchall()
    return [table[0] for table in tables]


def get_table_schema(conn, table_name):
    cursor = conn.cursor()
    cursor.execute(f"PRAGMA table_info({quote(table_name)})")
    return cursor.fetchall()


def sqlite_to_dot(db_name):
    # Connect to the sqlite database
    # (connect() would silently create a missing database)
    if not os.path.isfile(db_name):
        raise FileNotFoundError(f"Database not found: {db_name}")

    conn = sqlite3.connect(db_name)
    tables = get_table_list(conn)

    dot_schema = 'digraph G {\n'
    for table in tables:
        columns = get_table_schema(conn, table)
        for column in columns:
            dot_schema += f'{dot_quote(table)} -> {dot_quote(column[1])};\n'
    dot_schema += '}'
    conn.close()

    return dot_schema


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Generate DOT schema from a SQLite database.")
    parser.add_argument("dbname", help="The name of the SQLite database")

    args = parser.parse_args()

    # splitext keeps dots in directory names, e.g. "./mydb"
    dot_path = os.path.splitext(args.dbname)[0] + '.dot'
    if dot_path == args.dbname:
        dot_path += '.dot'  # never overwrite the input

    try:
        dot_schema = sqlite_to_dot(args.dbname)
        with open(dot_path, 'w', encoding='utf-8') as f:
            f.write(dot_schema)
    except (OSError, sqlite3.Error) as e:
        sys.exit(f"Error: {e}")

    print(f"Successfully wrote DOT schema to {dot_path}")
