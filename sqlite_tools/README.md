# sqlite_tools

Two small scripts for a look into a SQLite database. One saves image BLOBs as files. The other writes the tables and columns as a Graphviz DOT file.

## Requirements

Python 3, standard library only. To draw the DOT file, you also need Graphviz.

## Export images

```sh
python3 sqlite_image_exporter.py my.db
```

The script writes each image to `images/<fallback_name>.png` in the current directory. A `/` in a name becomes `_`. A repeated name gets the suffix `_2`, `_3`, and so on. A later run overwrites the files. The exit status is 1 if a write fails. The table and the two columns (`fallback_name`, `background_image`) are fixed in the query in `export_images`. Edit the query for your database.

## Export the schema

```sh
python3 sqlite_schema_exporter_for_dot.py my.db
dot -Tpng my.dot -o my.png
```

The first command writes `my.dot` next to the database. The second command is standard Graphviz use and draws the picture.

## Known limits

Image export:

- The file name is always `.png`, whatever the data contains.

Schema export:

- The graph has only table-to-column edges. It has no types, keys or relations.
- Columns with the same name in different tables become one node.
