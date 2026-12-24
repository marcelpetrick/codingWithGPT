import requests
import time
import os
import sys

# Set RECEIVER_URL to reach a receiver on another machine.
URL = os.environ.get('RECEIVER_URL', 'http://127.0.0.1:5000/upload')
TIMEOUT_SECONDS = 60

def send_file(filename):
    with open(filename, 'rb') as image:
        response = requests.post(URL, files={'file': image}, timeout=TIMEOUT_SECONDS)
    if response.ok:
        print('response:', response.json())  # should print the result: {'result': True/False}
    else:
        print('Error:', response.text)
        response.raise_for_status()

def processWithTiming(filename):
    startTime = time.time()
    send_file(filename)
    print(f"  processing took {time.time()-startTime}")

def main():
    try:
        for name in ('mojo.gif', 'cat.gif', 'frame09.gif'):
            processWithTiming(name)

        # stays within 1.2 seconds with request and processing
        for _ in range(9):
            processWithTiming('mojo.gif')
    except (OSError, requests.RequestException) as error:
        print(f'Error: {error}', file=sys.stderr)
        return 1
    return 0

if __name__ == '__main__':
    sys.exit(main())
