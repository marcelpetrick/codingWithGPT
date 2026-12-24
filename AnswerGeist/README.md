# Answergeist

A prototype desktop app that takes camera pictures of a second screen. The goal is to analyze the questionnaires on that screen. Only the capture part exists.

## Status

| Function | State |
|---|---|
| Select camera and resolution | implemented |
| Capture a picture, save it and show a thumbnail card | implemented |
| OCR of the image center | planned |
| AI analysis (OpenAI or local model), probability for each answer | planned |
| Hardware trigger, settings, archive view | planned |

The planned scope is in [functional_requirements.md](functional_requirements.md).

## Usage

You need Python 3 and a camera.

```bash
pip install -r requirements.txt
python answergeist.py
```

1. Select a camera. The app checks the indices 0 to 4.
2. Select a resolution. The default is 640x480.
3. Click **Capture Image**.

The app saves a JPEG to `output/` below the current directory. The file name is `Camera<index>_<date>_<time>.jpg`.

## Known limits

- The card status changes to "Complete" after a fixed 2 seconds. No analysis runs.
- With no camera, a click on **Capture Image** raises an `IndexError`.
- A second click during a capture replaces the only reference to the running capture thread. Nothing prevents this.
- Two captures in the same second use the same file name.
- The app does not check that the image was written.
