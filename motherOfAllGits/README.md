# motherOfAllGits

A Python script that clones all public repositories of a GitHub user into one folder. It saves you from cloning them one by one.

## Usage

Requirements: Python 3, the `requests` package and `git`.

```bash
pip install -r requirements.txt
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
- An API error, for example a rate limit, stops the script with a message. It then clones nothing.
- It does not update repositories that exist already. `git clone` fails for them, and the script ends with exit code 1.
