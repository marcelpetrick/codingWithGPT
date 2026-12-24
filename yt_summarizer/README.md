# yt_summarizer

This script turns a YouTube video into a transcript and a bullet-point summary. Use it to get the content of a video without watching it.

## Requirements

- Python 3
- `yt-dlp` and `ffmpeg` on the `PATH`
- An OpenAI API key in `OPENAI_API_KEY`
- Optional: the `whisper` command, for local transcription

```bash
pip install -r requirements.txt
export OPENAI_API_KEY=<your key>
```

## Usage

```bash
python3 yt_summarizer.py --url <youtube-url>
python3 yt_summarizer.py --url <youtube-url> --keep 1
```

| Argument | Meaning |
|---|---|
| `--url` | Video URL (required) |
| `--keep 1` | Keep all files in `yt_work_<timestamp>/` in the current directory |

Without `--keep 1`, the script works in a temporary directory and deletes it at the end. The summary is then only on the screen.

## Pipeline

1. `yt-dlp` downloads the video as `video_raw.mp4`.
2. `ffmpeg` extracts `audio.wav` (16 kHz, mono).
3. Local Whisper transcribes the audio (model `medium`, language `en`). If it is not available or fails, the OpenAI model `gpt-4o-transcribe` does this step.
4. The script saves `transcript_raw.txt`.
5. If `nltk` works, the script saves the 20 most frequent words in `keywords_local.txt`.
6. The OpenAI model `gpt-4.1` writes the summary to `summary.txt`.

To change the models or the language, edit `transcribe_local_whisper`, `transcribe_openai` and `summarize_openai`.

## Known limits

- The summary step always sends the transcript to OpenAI. A local Whisper does not make the script work offline.
- The script needs `OPENAI_API_KEY` at start, also when local Whisper is installed.
- The local Whisper step expects `transcript_local.txt`, but its command does not set this file name.
- The script does not split long audio or long transcripts.
- The keyword list is not part of the summary request.
- It downloads the video stream, although it uses only the audio.
- After a fatal error, the exit status is still 0.
