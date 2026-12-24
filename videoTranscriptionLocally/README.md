# videoTranscriptionLocally

A small script that turns a video file into a text transcript on your own computer, with `ffmpeg` and OpenAI's `whisper`. Put the result into any LLM to get a summary.

## Run

Requirements: Python 3, `ffmpeg` on the `PATH`, and the packages in `requirements.txt` (`openai-whisper`, `torch`).

```bash
cd videoTranscriptionLocally
pip install -r requirements.txt
python main.py foo.mp4    # foo.mp4 stands for your video
```

The transcript goes to `foo.mp4.transcript.md`, next to the video.

## Measured example

Without GPU support, transcription takes a while. This run used the CPU for a video of 38:31:

```
$ time python main.py foo.mp4

[1/3] Extracting audio...
  Duration: 00:38:31.55, start: 0.000000, bitrate: 961 kb/s
[2/3] Transcribing...
.venv/lib/python3.13/site-packages/whisper/transcribe.py:132: UserWarning: FP16 is not supported on CPU; using FP32 instead
[3/3] Saving transcript...

Transcript saved to: foo.mp4.transcript.md
python main.py foo.mp4  1429.78s user 6.50s system 588% cpu 4:03.93 total

$ wc foo.mp4.transcript.md
    0  6564 41746 foo.mp4.transcript.md
```

## Configuration

The only argument is the video file. The Whisper model is `base`. To use a different model, edit `whisper.load_model("base")` in `main.py`.

## Known limits

- The transcript is plain text on one line, without timestamps or speaker names.
- The script overwrites `foo.temp.wav` next to the video and deletes it after success. If transcription fails, the file stays.
