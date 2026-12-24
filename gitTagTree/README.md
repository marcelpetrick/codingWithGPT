# gitTagTree

This script prints a [Mermaid](https://mermaid.js.org/) graph of the version tags in a Git repository. It shows which local branches contain each tag.

## Usage

You need Git, Python 3 and [GitPython](https://pypi.org/project/GitPython/).

```sh
python3 -m pip install -r requirements.txt
python3 gitTagTree.py /path/to/repo > graph.mmd
```

The only argument is the path to the repository. The output is Mermaid flowchart text (`graph TD`).

[`mermaid.txt`](mermaid.txt) is a sample output from an earlier version of the script. It starts like this:

```
graph TD
    subgraph develop
        v.1.10.10(v.1.10.10) --> |develop| 7be8f9f
        v.1.10.11(v.1.10.11) --> |develop| e7ffcc3
```

The graph has one subgraph for each branch that contains a tag, with an edge from each tag to its short commit hash. Below the subgraphs, parent-to-child edges show commit history.

## Known limits

- The script reads only tags that start with `v` (constant in the code) and only local branches.
- The history edges follow only the first parent. Merged side branches are not shown.
- A history walk starts at the branch tip and stops at the first tagged or already visited commit.
- A tag that several branches contain appears in each of their subgraphs.
- The script writes branch and tag names into the graph without quotes or escapes.
