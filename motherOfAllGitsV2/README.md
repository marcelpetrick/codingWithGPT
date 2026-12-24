# motherOfAllGitsV2: clone or update all your GitHub repositories

This Python script gets your repository list from the GitHub API, including private repositories. It clones each one, or runs `git pull` if the directory exists. Use it to keep a local copy of all of them.

## Run

You need Python 3, `git` and the `requests` package.

```bash
pip install -r requirements.txt
mkdir -p ~/output_motherOfAllGitsV2
python3 motherOfAllGitsV2.py
```

| Option | Default | Meaning |
| --- | --- | --- |
| `--credentials` | `github_credentials.json` in the current directory | JSON file with the token |
| `--output` | `~/output_motherOfAllGitsV2` | existing directory for the clones |

The exit code is `1` if the list or a repository fails.

## Configuration

1. Create a token on [GitHub's token settings page](https://github.com/settings/tokens). Give it the `repo` scope to get private repositories.
2. Put your token into `github_credentials.json`. Git tracks this file with a placeholder, so do not commit your token. A safer way is a file outside the repository with `--credentials`.

```json
{
    "username": "your_github_username",
    "token": "your_personal_access_token"
}
```

## Example output

```text
------------ Cloning daily_alarm_2k ------------
Already up to date.
Updated repository: daily_alarm_2k

------------ Cloning DeepLearning.ai ------------
Already up to date.
Updated repository: DeepLearning.ai

------------ Cloning DevNotes ------------
Cloning into '/home/mpetrick/output_motherOfAllGitsV2/DevNotes'...
remote: Enumerating objects: 3956, done.
remote: Counting objects: 100% (661/661), done.
remote: Compressing objects: 100% (350/350), done.
remote: Total 3956 (delta 276), reused 605 (delta 242), pack-reused 3295
Receiving objects: 100% (3956/3956), 425.94 MiB | 23.64 MiB/s, done.
Resolving deltas: 100% (1819/1819), done.
Updating files: 100% (1063/1063), done.
Cloned repository: DevNotes
..
```

## Known limits

- The script passes the token to `git` through environment variables (git 2.31 or newer). It does not store the token in new clones.
- Clones from earlier versions can still have a token in `.git/config`. Remove it with `git remote set-url origin <URL without token>`.
- Directories use the repository name only. For a second repository with the same name, the script reports an error and skips it. It does the same after a rename or transfer on GitHub.
- The script does not use `username`.

## Author

Marcel Petrick - mail@marcelpetrick.it

For support, contact the author.

## License

This project is licensed under the GNU General Public License v3.0 (GPLv3).
