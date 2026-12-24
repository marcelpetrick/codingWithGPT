# Cat Detector with YOLOv5

Python scripts that use YOLOv5 to tell if a cat is in an animation or in a folder of frames.

![A white cat with orange patches stands on its hind legs at a balcony planter, next to a green watering can](testdata/mojo/frame05.gif)

## Requirements

- Python 3
- The `yolov5` package for the folder script
- Also `opencv-python` and `requests` for the download script

```bash
pip install yolov5 opencv-python requests
```

The weights file `yolov5s.pt` is in this directory. Run all commands from this directory, because the scripts use relative paths.

## Check a folder of frames

```bash
python3 catDetector_yolo_simplified.py testdata/mojo 15
```

| Argument | Meaning |
| --- | --- |
| 1 | Folder with `.jpg` or `.gif` images |
| 2 | Frame number limit: only files with a lower number are checked (`15` means `frame00` to `frame14`) |

File names must be a number, with optional letters in front, for example `frame07.gif`. The script stops at the first cat. Exit code `0` means cat, `1` means no cat.

`bash call-detect_cats.sh` runs the command above and prints the result as text.

## Check animations from the web

```bash
python3 catDetector_yolo.py
```

This first version downloads three `.gifv` files from Tumblr. It shows each frame in an OpenCV window for 500 ms until it finds a cat. To check other files, edit `urlList` in `main()`.

## Test data

`testdata/mojo/` holds frames `frame00.gif` to `frame21.gif` of a balcony scene with a time stamp.

## Known limits

- The download script has hard-coded URLs and does not check the HTTP status.
- The download script needs a desktop session for the OpenCV window.
- A crash of the folder script also gives exit code `1`. The shell script then reports "Cat is not detected."
- There is no requirements file, and the package versions are not pinned.
