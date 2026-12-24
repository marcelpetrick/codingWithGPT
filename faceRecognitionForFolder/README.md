# Face Recognition Filter for your own face

This script copies all photos that show your face from a folder into a separate output folder. It saves you the manual search through a large photo collection. It compares each photo with one reference photo and works offline.

## Usage

1. Create and activate a virtual environment:

   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   ```

2. Install the dependencies:

   ```bash
   python3 -m pip install -r requirements.txt
   ```

3. Edit the constants at the top of `main.py`.
4. Run the script:

   ```bash
   python3 main.py
   ```

| Constant | Meaning |
| --- | --- |
| `REFERENCE_IMAGE_PATH` | cropped, frontal photo of your face |
| `IMAGES_FOLDER` | folder with the photos to scan |
| `OUTPUT_FOLDER` | folder for the copies of the matches |
| `TOLERANCE` | match threshold, default `0.5`; a lower value is stricter |
| `CORES` | number of parallel processes, default `12` |

The script prints the result for each photo, a progress bar, and the number of matches and errors.

## Proof of concept

![Desktop during a run: editor, file manager with matched photos, and a terminal progress bar at 388 of 526 images](20250526_imageFilteringForMe_OrtusClub.png)

## Known limits

- The three paths are hard-coded to the author's machine. You must change them.
- The script scans only `.jpg`, `.jpeg` and `.png` files. It does not scan subfolders.
- It uses only the first face that it finds in the reference photo.
- The parent of `OUTPUT_FOLDER` must exist.
- A copy overwrites a file with the same name in the output folder.
