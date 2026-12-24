import tempfile
import os
import time


def main():
    # Create a temporary directory
    with tempfile.TemporaryDirectory() as temp_dir:
        print("Temporary directory:", temp_dir, flush=True)

        # Set the permissions for the temporary directory
        os.chmod(temp_dir, 0o700)  # Read, write, and execute permissions for the owner only

        # Create a temporary file inside the directory
        with tempfile.NamedTemporaryFile(dir=temp_dir, prefix="example_", suffix=".txt", delete=False) as temp_file:
            temp_file_path = temp_file.name
            print("Temporary file:", temp_file_path, flush=True)

            # Write some content to the temporary file
            temp_file.write(b"Example content")

            # Ensure that the content is written to disk
            temp_file.flush()

            # Set the permissions for the temporary file
            os.chmod(temp_file_path, 0o600)  # Read and write permissions for the owner only

            # Keep the file open until Ctrl+C, without using CPU time
            print("Press Ctrl+C to stop.", flush=True)
            try:
                while True:
                    time.sleep(1)
            except KeyboardInterrupt:
                print()

            # Do further operations with the temporary file...

        # The file is closed here. Because of delete=False, it still exists.

    # TemporaryDirectory has removed the directory and the file in it


if __name__ == "__main__":
    main()
