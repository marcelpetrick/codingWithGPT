import sys
import os
import subprocess
import tempfile

def extract_audio(video_path, audio_path):
    """Extracts audio from video using ffmpeg."""
    try:
        subprocess.run([
            "ffmpeg", "-y", "-i", video_path, "-vn", "-acodec", "pcm_s16le", "-ar", "16000", "-ac", "1", audio_path
        ], check=True)
    except subprocess.CalledProcessError:
        print("Failed to extract audio with ffmpeg.")
        sys.exit(1)
    except FileNotFoundError:
        print("ffmpeg not found. Install it and put it on the PATH.")
        sys.exit(1)

def transcribe_audio(audio_path):
    """Transcribes audio using Whisper."""
    # Imported here: loading it is slow, and the usage text must work without it
    try:
        import whisper
    except ImportError as e:
        print(f"Cannot import whisper ({e}). Run: pip install -r requirements.txt")
        sys.exit(1)

    model = whisper.load_model("base")
    result = model.transcribe(audio_path)
    return result["text"]

def main():
    usage = "Usage: python main.py <video_file>"
    if len(sys.argv) == 2 and sys.argv[1] in ("-h", "--help"):
        print(usage)
        return
    if len(sys.argv) != 2:
        print(usage)
        sys.exit(2)

    video_file = sys.argv[1]

    if not os.path.isfile(video_file):
        print(f"File not found: {video_file}")
        sys.exit(1)

    base_path = os.path.splitext(video_file)[0]
    transcript_file = video_file + ".transcript.md"

    # A new unique file, so that no existing file is overwritten or deleted
    handle, audio_file = tempfile.mkstemp(
        prefix=os.path.basename(base_path) + ".", suffix=".temp.wav",
        dir=os.path.dirname(os.path.abspath(video_file)))
    os.close(handle)

    try:
        print("\n[1/3] Extracting audio...")
        extract_audio(video_file, audio_file)

        print("[2/3] Transcribing...")
        transcript = transcribe_audio(audio_file)

        print("[3/3] Saving transcript...")
        with open(transcript_file, "w", encoding="utf-8") as f:
            f.write(transcript)
    finally:
        os.remove(audio_file)
    print(f"\nTranscript saved to: {transcript_file}")

if __name__ == "__main__":
    main()
