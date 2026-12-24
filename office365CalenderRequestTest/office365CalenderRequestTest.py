import sys
from datetime import datetime

from O365 import Account


def read_credentials(filename):
    credentials = {}
    with open(filename, 'r') as file:
        for line in file:
            if not line.strip():
                continue
            key, separator, value = line.partition('=')
            if not separator:
                raise ValueError(f"a line in {filename} has no '='")
            credentials[key.strip()] = value.strip()
    return credentials


def main():
    credentials_file = 'not_committed_secret_file.txt'
    # filestructure should look like this:
    #   CLIENT_ID=your_client_id_here
    #   CLIENT_SECRET=your_client_secret_here
    # also: is git-ignored
    try:
        credentials = read_credentials(credentials_file)
    except (OSError, ValueError) as error:
        sys.exit(f"Cannot read the credentials: {error}")

    client_id = credentials.get('CLIENT_ID')
    client_secret = credentials.get('CLIENT_SECRET')
    if not client_id or not client_secret:
        sys.exit(f"CLIENT_ID or CLIENT_SECRET is missing in {credentials_file}")

    #------

    account = Account((client_id, client_secret))
    if not account.is_authenticated:
        # prints a login URL and asks for the URL of the page you land on (OAuth2)
        if not account.authenticate(requested_scopes=['basic', 'calendar_all']):
            sys.exit("Authentication failed")

    calendar = account.schedule().get_default_calendar()
    if calendar is None:
        sys.exit("Cannot read the default calendar")

    # Example: List upcoming events
    events = calendar.get_events()
    for event in events:
        print(event)

    # Example: Create a new event
    new_event = calendar.new_event()
    new_event.subject = "fake meeting"
    new_event.start = datetime(2023, 12, 23, 10)
    new_event.end = datetime(2023, 12, 23, 11)
    if not new_event.save():
        sys.exit("Cannot save the event")


if __name__ == "__main__":
    main()
