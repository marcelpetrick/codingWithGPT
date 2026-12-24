import argparse
import base64
import json
import os
import re
import subprocess
import sys

import requests

def git_environment(token):
    """
    Build the environment for git. The token goes to git as an HTTP header through environment
    variables, so it is not part of a URL, a command line or .git/config.

    :param token: Personal Access Token for GitHub.
    :return: Environment dictionary for subprocess.run.
    """
    env = dict(os.environ)
    basic = base64.b64encode(f"x-access-token:{token}".encode()).decode()
    index = int(env.get("GIT_CONFIG_COUNT", "0"))
    env["GIT_CONFIG_COUNT"] = str(index + 1)
    env[f"GIT_CONFIG_KEY_{index}"] = "http.https://github.com/.extraHeader"
    env[f"GIT_CONFIG_VALUE_{index}"] = f"Authorization: Basic {basic}"
    env["GIT_TERMINAL_PROMPT"] = "0"  # fail instead of waiting for a password
    return env

def repo_identity(url):
    """Return 'owner/name' in lower case for an HTTPS or SSH repository URL."""
    path = re.sub(r"(\.git)?/*$", "", url.strip())
    return "/".join(re.split(r"[/:]", path)[-2:]).lower()

def clone_or_update_repo(repo_url, repo_name, env, output_path):
    """
    Clone or update a given repository.

    :param repo_url: URL of the repository to clone or update.
    :param repo_name: Name of the repository.
    :param env: Environment for git, see git_environment().
    :param output_path: Directory path where the repository will be cloned or updated.
    :return: True on success, else False.
    """
    repo_path = os.path.join(output_path, repo_name)
    if os.path.isdir(repo_path):
        # Do not pull if the directory belongs to another repository with the same name.
        origin = None
        if os.path.exists(os.path.join(repo_path, ".git")):
            result = subprocess.run(["git", "config", "--get", "remote.origin.url"],
                                    cwd=repo_path, capture_output=True, text=True)
            origin = result.stdout.strip()
        if not origin or repo_identity(origin) != repo_identity(repo_url):
            print(f"Error updating {repo_name}: {repo_path} is not a clone of {repo_url}")
            return False
        try:
            subprocess.run(["git", "pull"], cwd=repo_path, env=env, check=True)
            print(f"Updated repository: {repo_name}")
        except subprocess.CalledProcessError as e:
            print(f"Error updating {repo_name}: {e}")
            return False
    else:
        try:
            subprocess.run(["git", "clone", repo_url, repo_path], env=env, check=True)
            print(f"Cloned repository: {repo_name}")
        except subprocess.CalledProcessError as e:
            print(f"Error cloning {repo_name}: {e}")
            return False
    return True

def clone_all_repos(credentials_file, output_path="."):
    """
    Clone all repositories for a given user.

    :param credentials_file: Path to the JSON file containing GitHub credentials.
    :param output_path: Directory path where repositories will be cloned or updated. Default is current directory.
    :return: True if the list was read and every repository succeeded, else False.
    """
    # Expand the user's home directory path
    output_path = os.path.abspath(os.path.expanduser(output_path))

    if not os.path.isdir(output_path):
        print(f"Output path {output_path} does not exist.")
        return False

    try:
        with open(credentials_file, 'r') as file:
            token = json.load(file)['token']
    except (OSError, ValueError, KeyError, TypeError) as e:
        print(f"Cannot read a token from {credentials_file}: {e!r}")
        return False

    env = git_environment(token)
    url = "https://api.github.com/user/repos?per_page=100"
    headers = {'Authorization': f'token {token}', 'Accept': 'application/vnd.github.v3+json'}
    success = True

    while url:
        try:
            response = requests.get(url, headers=headers, timeout=30)
        except requests.RequestException as e:
            print(f"Failed to fetch repositories: {e}")
            return False
        if response.status_code != 200:
            print(f"Failed to fetch repositories: {response.status_code}")
            return False
        for repo in response.json():
            print(f"------------ Cloning {repo['name']} ------------")
            if repo['private']:
                print("Note: private repository")
            if not clone_or_update_repo(repo['clone_url'], repo['name'], env, output_path):
                success = False
            print("")  # newline as separator

        url = response.links.get('next', {}).get('url')

    return success

def main():
    parser = argparse.ArgumentParser(description="Clone or update all your GitHub repositories.")
    parser.add_argument("--credentials", default="github_credentials.json",
                        help="JSON file with the token (default: %(default)s)")
    parser.add_argument("--output", default="~/output_motherOfAllGitsV2",
                        help="existing directory for the clones (default: %(default)s)")
    args = parser.parse_args()
    return 0 if clone_all_repos(args.credentials, args.output) else 1

if __name__ == "__main__":
    sys.exit(main())
