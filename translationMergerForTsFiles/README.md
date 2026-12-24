# translationMergerForTsFiles

Fills `unfinished` entries in a Qt Linguist `.ts` file with finished translations from a second `.ts` file. It matches entries by their source text, so the context can differ.

## Run

Python 3, standard library only. Work on a copy or a version-controlled file: the script changes the target file in place.

```sh
python3 translationMerger.py target=recipebook_en_GB.ts source=translations_en_GB.ts
```

The two file names are examples. The repository contains no `.ts` files.

| Argument | Meaning |
|---|---|
| `target=<file>` | File with the `unfinished` entries. |
| `source=<file>` | File with the finished translations. |

Both arguments are required, in any order. The exit status is 0 on success, 1 for a file error and 2 for wrong arguments.

Test: `python3 -m unittest` in this directory.

## Batch run

`feeder.py` calls the merger for 16 locales:

```sh
python3 feeder.py
```

Run it in this directory. Each target is `recipebook_<locale>.ts`. The source file names are fixed in the `mappings` dictionary; edit it for your files. The `.ts` files are not part of the repository. After a failed locale, the script continues and ends with exit status 1.

## Known limits

- One source text gets one translation in all contexts. Only `unfinished` entries change.
- If the source file has several finished translations for one text, the first one wins.
- Plural forms (`numerusform`) are not copied.
- XML comments inside the `<TS>` element of the target file are lost.
