# gitMailmapConsolidator

This script reads `git shortlog -sne` output and proposes `.mailmap` entries. It targets one problem: one e-mail address that appears with several spellings of a name.

**Status:** experimental. The author's note in the script says that the tool does not work well.

## Usage

You need Git and Python 3. The script uses only the standard library.

Run it from this directory:

```sh
git -C /path/to/repo shortlog -sne HEAD | python3 gitMailmapConsolidator.py
```

For each e-mail address, the name with the most commits is the proper name. Another name of the same address gets an entry if its `difflib` similarity to the proper name is above 0.5:

```
Jane Doe <jane@example.com> jane doe <jane@example.com>
```

The entries go to stdout. Progress lines (names, similarity values, verdicts) go to stderr. Check the entries before you add them to `.mailmap`.

There are no arguments. To change the threshold, edit `similarity > 0.5` in `generate_mailmap`.

## Known limits

- The script groups by exact e-mail address. It never merges two different addresses of one person.
- A name with a similarity of 0.5 or lower gets no entry.
