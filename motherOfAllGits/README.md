# motherOfAllGits

A Python script that clones all public repositories of a GitHub user into one folder. It saves you from cloning them one by one.

## Usage

Requirements: Python 3, the `requests` package and `git`.

```bash
pip install requests
mkdir -p ../../MotherOfAllGitsOutput
python3 motherOfAllGits.py marcelpetrick ../../MotherOfAllGitsOutput
```

| Argument | Meaning |
|---|---|
| `name` | GitHub user name |
| `target` | Folder for the clones. It must exist. |

The script reads the repository list from the GitHub REST API, 100 entries per page, until a page is empty. Then it runs `git clone` for each repository, one after the other.

## Known limits

- It sends no token. Thus it sees only public repositories. For private ones, see [motherOfAllGitsV2](../motherOfAllGitsV2/README.md).
- An API error, for example a rate limit, ends the listing without a message. The list can then be empty or incomplete.
- It does not check the result of `git clone`. It does not update repositories that exist already.
