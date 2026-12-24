# WebP to GIF frames

This script splits an animated WebP file into single, static GIF files, one for each frame. Use it when you need the frames as separate images.

| Input: `mojo.webp` | Output: `mojo/frame00.gif` |
|---|---|
| <img src="mojo.webp" width="360" alt="Animated balcony garden with planters and a green watering can, with a time and date stamp"> | <img src="mojo/frame00.gif" width="360" alt="First extracted frame of the balcony garden, stamped 12:09:06 05/08/23"> |

## Usage

You need Python 3 and Pillow.

```sh
pip install -r requirements.txt
python webpToGif.py mojo.webp
```

The only argument is the path to the WebP file. The script creates a folder with the name of the input file, without the extension, next to that file. For a file without an extension, the folder name ends with `_frames`. It writes `frame00.gif`, `frame01.gif` and so on into this folder, at the input resolution. The folder `mojo/` holds an example result with 22 frames, `frame00.gif` to `frame21.gif`. It also holds `fullConvert.gif`, which this script does not write.

## Known limits

- GIF holds at most 256 colours, so colours can differ from the input.
- The single frames do not keep the frame timing.
- The script overwrites existing frame files without a question.
