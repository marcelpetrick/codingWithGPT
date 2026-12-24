# motherOfAllGitsV2: clone or update all your GitHub repositories

This Python script gets your repository list from the GitHub API, including private repositories. It clones each one, or runs `git pull` if the directory exists. Use it to keep a local copy of all of them.

## Run

You need Python 3, `git` and the `requests` package.

```bash
pip install -r requirements.txt
mkdir -p ~/output_motherOfAllGitsV2
python3 motherOfAllGitsV2.py
```

The script takes no arguments. Run it from this directory, because it reads `github_credentials.json` from the current directory.

## Configuration

1. Create a token on [GitHub's token settings page](https://github.com/settings/tokens). Give it the `repo` scope to get private repositories.
2. Put your data into `github_credentials.json`. `.gitignore` lists this file.

```json
{
    "username": "your_github_username",
    "token": "your_personal_access_token"
}
```

To change the credentials file or the output directory, edit the last line of the script. The output directory must exist.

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

- For private repositories, the script puts the token into the clone URL. Git stores it as plain text in `.git/config` of each clone. A failed clone can also print it.
- Directories use the repository name only. Two repositories with the same name from different owners collide.
- The script does not use `username`. `requirements.txt` lists `gitpython`, but the script does not import it.

## Author

Marcel Petrick - mail@marcelpetrick.it

For support, contact the author.

## License

This project is licensed under the GNU General Public License v3.0 (GPLv3).
