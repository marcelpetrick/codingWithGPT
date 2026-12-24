# Office 365 calendar access test

A short experiment to read your own Office 365 calendar with the Python `O365` library. It was the first step for a room occupancy app.

**Status: paused.** The app registration failed with "Access denied" (see below).

## Run

You need Python 3, the packages in `requirements.txt`, and a registered application with a client ID and a client secret.

```bash
pip install -r requirements.txt
python3 office365CalenderRequestTest.py
```

Create `not_committed_secret_file.txt` in the current directory. Git ignores this file.

```text
CLIENT_ID=your_client_id_here
CLIENT_SECRET=your_client_secret_here
```

The script is meant to log in through OAuth2 (scopes `basic` and `calendar_all`), print the events of the default calendar, and create an event. For the login it prints a URL and asks you to paste the address of the page where you land. The library saves the token in `o365_token.txt`, which Git ignores.

## Known limits

- The script writes to your calendar. Each run that reaches the end creates a "fake meeting" on 2023-12-23, 10:00 to 11:00.
- The login and calendar calls are not tested against Office 365.

## Why it stopped

```
Access denied

You do not have access

You don’t have permission to register applications in the XYZ  directory. To request access, contact your administrator.
Summary
Ctrl+C to copy
Copy to clipboard the value for Copy error summary to clipboard

    Session ID
    bd91d99f886641ce9254728404f61061
    Resource ID
    Not available
    Extension
    Microsoft_AAD_RegisteredApps
    Content
    CreateApplicationBlade
    Error code
    403
```
