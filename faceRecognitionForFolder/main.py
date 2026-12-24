import argparse
import sys
import face_recognition
from pathlib import Path
import shutil
from tqdm import tqdm
import multiprocessing as mp

TOLERANCE = 0.5  # Adjust for stricter or looser matching
CORES = 12  # Number of parallel processes

def process_image(args):
    image_path, reference_encoding, tolerance = args
    try:
        unknown_image = face_recognition.load_image_file(image_path)
        unknown_encodings = face_recognition.face_encodings(unknown_image)
        for unknown_encoding in unknown_encodings:
            match = face_recognition.compare_faces([reference_encoding], unknown_encoding, tolerance=tolerance)[0]
            if match:
                return (image_path, True, None)
        return (image_path, False, None)
    except Exception as e:
        return (image_path, False, str(e))

def parse_args(argv=None):
    parser = argparse.ArgumentParser(description="Copy all photos that show your face into a separate folder.")
    parser.add_argument("reference", type=Path, help="cropped, frontal photo of your face")
    parser.add_argument("images", type=Path, help="folder with the photos to scan")
    parser.add_argument("output", type=Path, nargs="?", help="folder for the matches (default: <images>/meFiltered)")
    args = parser.parse_args(argv)
    if not args.reference.is_file():
        parser.error(f"reference photo not found: {args.reference}")
    if not args.images.is_dir():
        parser.error(f"not a folder: {args.images}")
    if args.output is None:
        args.output = args.images / "meFiltered"
    if args.output.resolve() == args.images.resolve():
        parser.error("the output folder must differ from the photo folder")
    return args

def main():
    args = parse_args()

    # Load reference face encoding
    try:
        reference_image = face_recognition.load_image_file(args.reference)
    except OSError as e:
        sys.exit(f"Cannot read reference image: {e}")
    reference_encodings = face_recognition.face_encodings(reference_image)
    if not reference_encodings:
        sys.exit(f"No face found in reference image: {args.reference}")
    reference_encoding = reference_encodings[0]

    image_files = [
        img for img in args.images.iterdir()
        if img.is_file() and img.suffix.lower() in {".jpg", ".jpeg", ".png"}
    ]
    total_images = len(image_files)
    if not total_images:
        sys.exit(f"No .jpg, .jpeg or .png file in: {args.images}")
    args.output.mkdir(parents=True, exist_ok=True)
    print(f"Processing {total_images} images using {CORES} cores...")

    matches = 0
    errors = 0

    # Prepare arguments for each image
    tasks = [(img, reference_encoding, TOLERANCE) for img in image_files]

    # Use multiprocessing pool
    with mp.Pool(CORES) as pool:
        results = []
        for result in tqdm(pool.imap_unordered(process_image, tasks), total=total_images, desc="Scanning images", unit="img"):
            results.append(result)
            image_path, match, error = result
            if error:
                print(f"⚠️ Error ({image_path.name}): {error}")
                errors += 1
            elif match:
                print(f"✔️ Match: {image_path.name}")
                shutil.copy(image_path, args.output / image_path.name)
                matches += 1
            else:
                print(f"✖️ No match: {image_path.name}")

    print(f"\nDone! Processed {total_images} images.")
    print(f"Matches found: {matches}")
    print(f"Errors: {errors}")
    if errors:
        sys.exit(1)

if __name__ == "__main__":
    main()
