# youtubePlayer

A small PyQt5 music player. Type a song title and press Play. It takes the first YouTube hit, downloads the audio and plays it.

![Player window with the search text "bach jauchzet" and the buttons Play and Stop, in front of console output](workingPlayer.png)

## Usage

You need Python 3.11 or later. `requirements.txt` holds `moviepy` at 1.0.3, because the code imports `moviepy.editor`, which 2.x removed.

For full YouTube support, `yt-dlp` also needs a JavaScript runtime. Install [Deno](https://deno.land) and make sure that `deno` is on your `PATH`. `requirements.txt` installs the matching `yt-dlp-ejs` package through `yt-dlp[default]`.

```bash
pip install -r requirements.txt
python miniPlayerExample.py
```

The player converts the downloaded file (for example `*.webm`) to `*.ogg` for `pygame`. This causes a delay before the song starts. Both files go to the current directory. Stop and the next Play delete them.

## Files

| File | Content |
|---|---|
| `miniPlayerExample.py` | The player to run |
| `youtubePlayer.py` | Unfinished player with a table of songs from `lovedSongs.txt`. A click on a song does nothing |
| `lastFmCrawler.py` | Scraper for the loved tracks of a last.fm user |
| `directSearchTest.py` | Test of the YouTube search: prints the first hit for a fixed query |
| `lovedSongs.txt` | Song list, one `(artist, track)` tuple per line |

### last.fm scraper

```bash
pip install -r requirements.txt
python lastFmCrawler.py
```

Set the user name in `scrapypediscrap()` before you run it. The script waits 10 seconds before each page. It then overwrites `lovedSongs.txt` in the current directory. If it finds no track, it keeps the file.

## Known limits

- The GUI does not respond during the search, download and conversion.
- The search reads the YouTube result page with a regular expression. A page change can break it.

## History

GPT-4 recommended PyQt. Its first suggestions for the search and playback packages did not work in the constrained setup. A working version needed many changed prompts and much trial and error.

## Why?

This is the starting point for a visual front end to the last.fm scraper, which was written some years earlier.
