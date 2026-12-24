# gitTagTree

This script prints a [Mermaid](https://mermaid.js.org/) graph of the version tags in a Git repository. It shows which local branches contain each tag.

## Usage

You need Git, Python 3 and [GitPython](https://pypi.org/project/GitPython/).

```sh
pip install GitPython
python3 gitTagTree.py /path/to/repo > graph.mmd
```

The only argument is the path to the repository. The output is Mermaid flowchart text (`graph TD`).

[`mermaid.txt`](mermaid.txt) is a sample output. It starts like this:

```
graph TD
    subgraph develop
        v.1.10.10(v.1.10.10) --> |develop| 7be8f9f
        v.1.10.11(v.1.10.11) --> |develop| e7ffcc3
```

The graph has one subgraph for each branch that contains a tag, with an edge from each tag to its short commit hash. Below the subgraphs, parent-to-child edges show commit history.

## Known limits

- The script reads only tags that start with `v` (constant in the code) and only local branches.
- A tag on the newest commit of a branch does not count for that branch, because `iter_parents()` leaves out that commit.
- The history edges follow only the first parent. Merged side branches are not shown.
- A history walk does not stop at every tagged commit. It knows only the tags of the last processed branch, because the loop reuses the variable `tags`.
- A tag that several branches contain appears in each of their subgraphs.
- The script writes branch and tag names into the graph without quotes or escapes.
- For a directory that is not a Git repository, the script prints an error to stdout but exits with status 0.
