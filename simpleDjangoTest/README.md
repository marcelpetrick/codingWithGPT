# Simple Django test

A small Django service stores text and returns it over HTTP. A client sends requests in an endless loop, and a shell script watches the Python processes during that load.

| Part | Job |
| --- | --- |
| `testproject/` | Django project with the app `testapp` and a SQLite database |
| `testrunner.py` | Sends one POST and one GET, waits 100 ms, and repeats |
| `pythonWatcher.sh` | Prints file descriptor and task counts of each Python process every second |

## Usage

Requirements: Python 3, Django (the project was generated with 4.2.4) and `requests`. The watcher needs Linux, `bash` and `pgrep`.

1. Install the packages.
2. Start the server in the first terminal.
3. Start the client in a second terminal.
4. Start the watcher in a third terminal.

```sh
# all commands start in simpleDjangoTest/
pip install django requests

# terminal 1
cd testproject
python manage.py migrate
python manage.py runserver

# terminal 2
python testrunner.py

# terminal 3
bash pythonWatcher.sh
```

Stop the client and the watcher with Ctrl+C.

## HTTP interface

| Request | Effect |
| --- | --- |
| `POST /putData/` with form field `data` | Saves the text |
| `GET /getData/` | Returns all saved texts as JSON |

The client uses `http://localhost:8000`. To change the address, edit `BASE_URL` in `testrunner.py`.

## Known limits

- This is a development setup only: `DEBUG` is on, CSRF protection is off, and the secret key is in `settings.py`.
- `getData` returns every row. The response grows with each client iteration.
- `put_data` returns no response object for requests other than POST. It does not check for a missing `data` field.
- The watcher lists each process with "python" in its command line, not only the server. This includes the watcher.
- `testapp/tests.py` contains no tests. There is no requirements file.
