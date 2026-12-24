# youtubePlayer

A small PyQt5 music player. Type a song title and press Play. It takes the first YouTube hit, downloads the audio and plays it.

![Player window with the search text "bach jauchzet" and the buttons Play and Stop, in front of console output](workingPlayer.png)

## Usage

You need Python 3 and these packages. `moviepy` must be older than 2.0, because the code imports `moviepy.editor`.

```bash
pip install PyQt5 pygame yt-dlp "moviepy<2"
python miniPlayerExample.py
```

The player converts the downloaded file (for example `*.webm`) to `*.ogg` for `pygame`. This causes a delay before the song starts. Both files go to the current directory. Stop deletes them.

## Files

| File | Content |
|---|---|
| `miniPlayerExample.py` | The player to run |
| `youtubePlayer.py` | Unfinished player with a table of songs from `lovedSongs.txt` |
| `lastFmCrawler.py` | Scraper for the loved tracks of a last.fm user |
| `directSearchTest.py` | Test of the YouTube search: prints the first hit for a fixed query |
| `lovedSongs.txt` | Song list, one `(artist, track)` tuple per line |

### last.fm scraper

```bash
pip install requests beautifulsoup4 lxml
python lastFmCrawler.py
```

Set the user name in `scrapypediscrap()` before you run it. The script waits 10 seconds before each page. It then overwrites `lovedSongs.txt`.

## Known limits

- The GUI does not respond during the search, download and conversion.
- If you press Play again before Stop, the earlier files can stay on disk.
- The search reads the YouTube result page with a regular expression. A page change can break it.
- In `youtubePlayer.py`, the Play and Stop buttons are not connected. `play_song` also reads a field that does not exist.
- `youtubePlayer.py` runs `eval()` on each line of `lovedSongs.txt`. Do not use a list from an unknown source.
- `youtubePlayer.py` must start in this directory, because the path `lovedSongs.txt` is relative.
- `lastFmCrawler.py` passes its HTTP headers as query parameters, so they are not sent as headers.

## History

GPT-4 recommended PyQt. Its first suggestions for the search and playback packages did not work in the constrained setup. A working version needed many changed prompts and much trial and error.

## Why?

This is the starting point for a visual front end to the last.fm scraper, which was written some years earlier.
