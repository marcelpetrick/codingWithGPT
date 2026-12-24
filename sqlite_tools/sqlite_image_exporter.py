import sqlite3
import os
import sys
import argparse

def export_images(db_name):
    """Export all images. Return the number of failed writes."""
    # sqlite3.connect() would silently create a missing database
    if not os.path.isfile(db_name):
        raise FileNotFoundError(f"Database not found: {db_name}")

    conn = sqlite3.connect(db_name)
    try:
        # Select the columns
        data = conn.execute("SELECT fallback_name, background_image FROM bora_recipe").fetchall()
    finally:
        conn.close()

    print(f"Fetched {len(data)} rows from the database.")

    # If the data directory doesn't exist, create it
    os.makedirs('images', exist_ok=True)

    used_paths = set()
    failed = 0

    # Loop through the rows and save each image
    for i, row in enumerate(data):
        name, image = row
        if image is None:
            print(f"Row {i + 1} / {len(data)}: no image data for {name!r}, skipped")
            continue

        # A path separator in the name must not leave the images directory
        stem = str(name).replace('/', '_').replace(os.sep, '_')
        image_path = os.path.join('images', f"{stem}.png")
        # Rows with the same name must not overwrite each other
        counter = 2
        while image_path in used_paths:
            image_path = os.path.join('images', f"{stem}_{counter}.png")
            counter += 1
        used_paths.add(image_path)

        print(f"Processing row {i + 1} / {len(data)}: Saving image as {image_path}")

        # Write the image data to a file
        try:
            if not isinstance(image, bytes):
                raise TypeError(f"value is {type(image).__name__}, not a BLOB")
            with open(image_path, 'wb') as file:
                file.write(image)
        except (OSError, TypeError, ValueError) as e:
            print(f"Failed to write image {image_path}: {e}", file=sys.stderr)
            failed += 1
        else:
            print(f"Successfully saved image as {image_path}")

    print(f"Finished exporting images. Failed: {failed}")
    return failed

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Export images from a SQLite database.")
    parser.add_argument("dbname", help="The name of the SQLite database")

    args = parser.parse_args()

    try:
        failed = export_images(args.dbname)
    except (OSError, sqlite3.Error) as e:
        sys.exit(f"Error: {e}")
    sys.exit(1 if failed else 0)
