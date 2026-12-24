# Face Recognition Filter for your own face

This script copies all photos that show your face from a folder into a separate output folder. It saves you the manual search through a large photo collection. It compares each photo with one reference photo and works offline.

## Usage

1. Create and activate a virtual environment:

   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   ```

2. Install the dependencies. Install CMake and a C++ compiler first, because `dlib` builds from source.

   ```bash
   python3 -m pip install -r requirements.txt
   ```

3. Run the script:

   ```bash
   python3 main.py path/to/me.jpg path/to/photos [path/to/output]
   ```

Without an output folder, the copies go to `meFiltered` in the photo folder.

| Constant in `main.py` | Meaning |
| --- | --- |
| `TOLERANCE` | match threshold, default `0.5`; a lower value is stricter |
| `CORES` | number of parallel processes, default `12` |

The script prints the result for each photo, a progress bar, and the number of matches and errors. The exit code is not 0 if an input is missing, no face or photo is found, or a photo fails.

## Proof of concept

![Desktop during a run: editor, file manager with matched photos, and a terminal progress bar at 388 of 526 images](20250526_imageFilteringForMe_OrtusClub.png)

## Known limits

- The script scans only `.jpg`, `.jpeg` and `.png` files. It does not scan subfolders.
- It uses only the first face that it finds in the reference photo.
- A copy overwrites a file with the same name in the output folder.
