import os
import sys
import time
from PIL import Image

TARGET_SIZE = (1080, 1080)
BACKGROUND_COLOR = (255, 255, 255)  # White background

def get_sorted_png_files(directory: str):
    """Return a sorted list of PNG files in the given directory."""
    return sorted(
        (f for f in os.listdir(directory) if f.lower().endswith(".png")),
        key=str.lower
    )

def resize_and_pad_image(image: Image.Image, size=(1080, 1080), background=(255, 255, 255)) -> Image.Image:
    """
    Resize an image to fit within 'size' while maintaining aspect ratio.
    Pad with 'background' color to make it exactly 'size'.
    """
    img_ratio = image.width / image.height
    target_ratio = size[0] / size[1]

    if img_ratio > target_ratio:
        new_width = size[0]
        new_height = max(1, round(size[0] / img_ratio))
    else:
        new_height = size[1]
        new_width = max(1, round(size[1] * img_ratio))

    resized_image = image.resize((new_width, new_height), Image.LANCZOS)

    new_image = Image.new("RGB", size, background)
    paste_position = (
        (size[0] - new_width) // 2,
        (size[1] - new_height) // 2
    )
    # Use the alpha channel as mask, so transparent areas show the background
    mask = resized_image if resized_image.mode == "RGBA" else None
    new_image.paste(resized_image, paste_position, mask)

    return new_image

def create_pdf_from_pngs(directory: str, output_pdf: str):
    png_files = get_sorted_png_files(directory)

    if not png_files:
        print("No PNG files found in the directory.", file=sys.stderr)
        return False

    images = []

    for file_name in png_files:
        file_path = os.path.join(directory, file_name)
        with Image.open(file_path) as img:
            img_rgba = img.convert("RGBA")
            processed_img = resize_and_pad_image(img_rgba, TARGET_SIZE, BACKGROUND_COLOR)
            images.append(processed_img)

    images[0].save(
        output_pdf,
        "PDF",
        resolution=300.0,
        save_all=True,
        append_images=images[1:]
    )

    print(f"PDF created successfully: {output_pdf}")
    return True

def generate_output_filename(prefix="result", extension="pdf") -> str:
    timestamp = time.strftime("%Y%m%d_%H%M%S")
    return f"{prefix}_{timestamp}.{extension}"

if __name__ == "__main__":
    output_pdf_name = generate_output_filename()
    if not create_pdf_from_pngs(".", output_pdf_name):
        sys.exit(1)
