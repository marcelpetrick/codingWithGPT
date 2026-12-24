# LinkedIn API test

A small experiment with the `linkedin-api` Python package.
The script logs in to LinkedIn, calls `get_feed_posts()` and prints the URL of each returned post. The URL contains the post URN.

## Usage

1. Install the packages: `pip install -r requirements.txt`
2. Create `config.ini` in this directory, or edit it if it exists:

   ```ini
   [linkedin]
   email = your_email@example.com
   password = your_password
   ```

3. Run the script from this directory: `python3 getNewsfeed.py`

The script has no arguments. It reads `config.ini` from the current directory. The exit code is `1` on an error.

## Known issues

- LinkedIn can answer with `CHALLENGE`. Log out in the browser, log in again, then run the script again. The script does not handle this response.
- `config.ini` holds the password in plain text. `.gitignore` lists the file, but Git already tracks it. Do not commit your password.
