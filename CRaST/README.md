# CRaST: Completely Random Speed Test

A Python script that downloads the same file again and again and prints the download speed. Use it to watch how your internet speed changes over time.

## Usage

Requires Python 3.11 or later and `requests`.

```bash
pip install -r requirements.txt
python CRaST.py
```

To use the Poetry lockfile instead:

```bash
pip install poetry
poetry install
poetry run python CRaST.py
```

The script runs until you press Ctrl+C. It waits 10 seconds after each download. If the server sends no data for 30 seconds, the script prints an error and tries again.

To test with a different file, edit `url` in `main()`. The default is a 7.7 MB ISO file from archive.org.

## Example output

```text
02:07:58 | File Size: 7.69 MB | Time: 4.75 s | Speed: 12.95 Mbps
02:08:11 | File Size: 7.69 MB | Time: 3.27 s | Speed: 18.81 Mbps
02:08:38 | File Size: 7.69 MB | Time: 17.63 s | Speed: 3.49 Mbps
02:09:16 | File Size: 7.69 MB | Time: 27.25 s | Speed: 2.26 Mbps
02:09:40 | File Size: 7.69 MB | Time: 14.50 s | Speed: 4.24 Mbps
```

## Known limits

- The script prints to the console only. It does not write a log file.
- The timestamp has the time (`HH:MM:SS`) but no date.
- The 30-second timeout does not limit the total time of a slow download.
- The script holds the whole file in memory.

## Author

Marcel Petrick - mail@marcelpetrick.it
