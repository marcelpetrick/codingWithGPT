import os
import shutil
import sys
import logging
from PIL import Image, ImageOps
from typing import List

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

SUPPORTED_EXTENSIONS = ('.jpg', '.jpeg', '.webp', '.wbp', '.png')

def create_output_folder(folder_path: str) -> None:
    """Create folder if it doesn't exist."""
    os.makedirs(folder_path, exist_ok=True)
    logger.debug(f"Output folder checked/created at: {folder_path}")

def get_image_files(directory: str) -> List[str]:
    """Return a list of supported image files in a directory."""
    return [
        f for f in os.listdir(directory)
        if os.path.isfile(os.path.join(directory, f)) and f.lower().endswith(SUPPORTED_EXTENSIONS)
    ]

def convert_to_png(src_path: str, dest_path: str) -> None:
    """Convert an image to PNG and save it to dest_path."""
    try:
        with Image.open(src_path) as img:
            # Apply the camera orientation tag, else photos can end up rotated
            img = ImageOps.exif_transpose(img).convert('RGBA')
            img.save(dest_path, 'PNG', optimize=True)
            logger.info(f"Converted {src_path} -> {dest_path}")
    except Exception as e:
        logger.error(f"Failed to convert {src_path}: {e}")
        raise

def copy_png(src_path: str, dest_path: str) -> None:
    """Copy PNG file to destination."""
    try:
        shutil.copy2(src_path, dest_path)
        logger.info(f"Copied {src_path} -> {dest_path}")
    except Exception as e:
        logger.error(f"Failed to copy {src_path}: {e}")
        raise

def process_images(input_dir: str = '.', output_dir: str = 'png') -> int:
    """
    Process all images in input_dir and output PNGs to output_dir.
    Return the number of images that failed.
    """
    create_output_folder(output_dir)
    # PNG sources come first, so that they keep their own name
    image_files = sorted(get_image_files(input_dir),
                         key=lambda f: (not f.lower().endswith('.png'), f))

    logger.info(f"Found {len(image_files)} image(s) to process.")

    used_names = set()
    failures = 0
    for file_name in image_files:
        src_path = os.path.join(input_dir, file_name)
        base_name, extension = os.path.splitext(file_name)
        dest_name = f"{base_name}.png"
        counter = 1
        # Compare in lower case for file systems that ignore case
        while dest_name.lower() in used_names:
            suffix = extension[1:] if counter == 1 else f"{extension[1:]}_{counter}"
            dest_name = f"{base_name}_{suffix}.png"
            counter += 1
        used_names.add(dest_name.lower())
        dest_path = os.path.join(output_dir, dest_name)

        try:
            if file_name.lower().endswith('.png'):
                copy_png(src_path, dest_path)
            else:
                convert_to_png(src_path, dest_path)
        except Exception:
            failures += 1  # already logged, continue with the other images

    logger.info(f"Processing complete! {failures} failure(s).")
    return failures

if __name__ == "__main__":
    sys.exit(1 if process_images() else 0)
