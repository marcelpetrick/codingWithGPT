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
| `target=<file>` | File with the `unfinished` entries. It must be the first argument. |
| `source=<file>` | File with the finished translations. It must be the second argument. |

The script reads only the position of each argument, not the word before `=`. If you swap them, it changes the wrong file. A path must not contain `=`.

## Batch run

`feeder.py` calls the merger for 16 locales:

```sh
python3 feeder.py
```

Run it in this directory. Each target is `recipebook_<locale>.ts`. The source file names are fixed in the `mappings` dictionary; edit it for your files. The `.ts` files are not part of the repository.

## Known limits

- **Check the result before you use it.** From the code, the header handling can overwrite the `<TS ...>` start tag and leave invalid XML. This was not confirmed by a run.
- One source text gets one translation in all contexts. This also replaces finished target entries with the same text.
- If the source file has several translations for one text, the last one wins.
- Plural forms (`numerusform`) are not copied.
- XML comments in the target file are lost.
- `feeder.py` starts `python`, not `python3`, and continues after a failed call.
