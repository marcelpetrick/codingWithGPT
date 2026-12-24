# Write me a python3 script, which takes a github user-name (like "marcelpetrick") and then retrieves a list of all the available repositories. Most likely those will be just the publicly visible. But if there is a way to see the invisible ones, then tell me as well.
# The script should also allow to clone all those repositories to a given path. clone one by one repo.

import requests
import subprocess
import argparse
import os
import sys

# Reads all pages of the GitHub REST API, 100 repositories per page.
def get_repos(username):
    page = 1
    repos = []
    while True:
        url = f"https://api.github.com/users/{username}/repos?page={page}&per_page=100"
        response = requests.get(url, timeout=30)
        if response.status_code != 200:
            # An incomplete list must not look like a complete one.
            raise RuntimeError(f"GitHub API returned {response.status_code} {response.reason} for {url}")
        current_page_repos = response.json()
        if not current_page_repos:
            break
        repos.extend(current_page_repos)
        page += 1
    return [repo['clone_url'] for repo in repos]

def clone_repos(repos, path):
    """Clone every repository into path. Return the URLs that failed."""
    failed = []
    for repo in repos:
        if subprocess.run(['git', 'clone', repo], cwd=path).returncode != 0:
            failed.append(repo)
    return failed

def main():
    parser = argparse.ArgumentParser(description='Clone all public repositories for a given GitHub user.')
    parser.add_argument('name', type=str, help='GitHub username')
    parser.add_argument('target', type=str, help='Path to clone repositories')
    args = parser.parse_args()

    if not os.path.isdir(args.target):
        sys.exit(f"Error: target folder does not exist: {args.target}")

    try:
        repos = get_repos(args.name)
    except (requests.RequestException, RuntimeError) as error:
        sys.exit(f"Error: cannot list the repositories: {error}")

    try:
        failed = clone_repos(repos, args.target)
    except OSError as error:
        sys.exit(f"Error: cannot run git: {error}")
    if failed:
        sys.exit(f"Error: git clone failed for {len(failed)} of {len(repos)}: {', '.join(failed)}")

if __name__ == "__main__":
    main()

# python3 motherOfAllGits.py marcelpetrick ../../MotherOfAllGitsOutput
