# Local realtime voice transcriber

A draft desktop app (PyQt6) that turns microphone audio into text while you speak. It uses Vosk models on your own machine, so no audio goes to a cloud service.

![The app window with model directory, input device, Start, Stop and Clear buttons, and several lines of transcribed English speech](screenshot.png)

## Requirements

- Python 3 with the packages in `requirements.txt`
- The PortAudio system library (used by `sounddevice`)
- A Vosk model from <https://alphacephei.com/vosk/models>, downloaded and unpacked

## Run

1. Install the packages:
   ```sh
   pip install -r requirements.txt
   ```
2. Unpack a model, for example to `model/vosk-model-small-en-us-0.15`.
3. Start the app:
   ```sh
   python main.py
   ```
4. Select the model directory with **Browse…**.
5. Select the input device.
6. Press **Start recording**.

The partial result changes while you speak. Final lines collect in the text field, which you can edit after you press **Stop**.

## Configuration

At start, the app uses the first valid model directory from this list:

1. The saved directory from the last session
2. The environment variable `VOSK_MODEL_PATH`
3. `./model` in the current directory

Point to the model directory itself, not to a parent directory with several models.

The app saves your choices in `~/.config/realtimeLocalVoiceTranscriptionWithUI/settings.ini` (keys `model/model_dir` and `audio/device_index`):

```
   ~/.config/realtimeLocalVoiceTranscriptionWithUI  pwd                                                                                            ✔ 
/home/mpetrick/.config/realtimeLocalVoiceTranscriptionWithUI
    ~/.config/realtimeLocalVoiceTranscriptionWithUI  ls -lah                                                                                        ✔ 
total 12K
drwxr-xr-x  2 mpetrick mpetrick 4.0K Mar  4 16:34 .
drwxrwxrwx 67 mpetrick mpetrick 4.0K Mar  4 16:34 ..
-rw-r--r--  1 mpetrick mpetrick  147 Mar  4 16:34 settings.ini
    ~/.config/realtimeLocalVoiceTranscriptionWithUI     
```

## Recorded test run (version 0.1.0)

This run ended with a core dump. The code is now at version 0.1.5.

```
 python main.py          ✔  realtimeLocalVoiceTranscriberWithUI  
[INFO] Starting application (version 0.1.0)
[INFO] Initializing main window
[INFO] Refreshing microphone device list
[INFO] Querying audio input devices
[INFO] Found 6 input devices
[INFO] Using default model path: /home/mpetrick/repos/codingWithGPT/realtimeLocalVoiceTranscriberWithUI/model
[INFO] GUI started
[INFO] User opened model directory dialog
[INFO] User selected model directory: /home/mpetrick/repos/codingWithGPT/realtimeLocalVoiceTranscriberWithUI/model/vosk-model-small-en-us-0.15
[INFO] User pressed START recording
[INFO] Starting worker thread (device_index=2)
[INFO] Worker start requested (device_index=2)
[INFO] Loading Vosk model from: /home/mpetrick/repos/codingWithGPT/realtimeLocalVoiceTranscriberWithUI/model/vosk-model-small-en-us-0.15
[INFO] Model successfully loaded
[INFO] Opening microphone stream (device=2)
[INFO] Audio stream started
[INFO] Partial transcription: test
[INFO] Partial transcription: test test
[INFO] Partial transcription: test test test
[INFO] Partial transcription: test test test
[INFO] Partial transcription: test test test test
[INFO] Partial transcription: test test test test
[INFO] Partial transcription: test test test test
[INFO] Final transcription: test test test test
[INFO] Partial transcription: for
[INFO] Final transcription: for
zsh: IOT instruction (core dumped)  python main.py
```

## Known limits

- You cannot select the input device with index 0. The app replaces it with the default input device.
- Closing the window during a recording does not wait for the worker thread to end.
- If **Stop** takes more than 2.5 seconds, the app terminates the worker thread.
- The app does not save the transcript to a file. Copy the text from the window.
