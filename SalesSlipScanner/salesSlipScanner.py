import requests
import os
import io
import re
import sys
import base64
from PIL import Image

def send_base64_image_to_openai(base64_image: str, api_key: str) -> dict:
    """
    Sends a base64-encoded image to OpenAI and returns the JSON response.

    Args:
    - base64_image (str): The base64-encoded image string.
    - api_key (str): Your OpenAI API key.
    """
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_key}"
    }

    payload = {
        "model": "gpt-4-vision-preview",
        "messages": [
            {
                "role": "user",
                "content": [
                    {
                        "type": "text",
                        "text": "What is the sum to pay in the given sales slip? It is a german sales slip for groceries or gas. Search for someethhing like `Summe` or `zu zahlen`. Just return the sum in format `Euro Comma Cent`. No currency character. No other return text in the response. If no number was found, return NaN."
                    },
                    {
                        "type": "image_url",
                        "image_url": {
                            "url": f"data:image/jpeg;base64,{base64_image}"
                        }
                    }
                ]
            }
        ],
        "max_tokens": 300
    }

    response = requests.post("https://api.openai.com/v1/chat/completions", headers=headers, json=payload, timeout=60)
    #print(f"Response: {response.json()}")
    response.raise_for_status()
    return response.json()

# ----------------------------

class ImageScanner:
    def __init__(self, directory_path: str):
        self.directory_path = directory_path
        self.supported_extensions = ['.gif', '.jpg', '.png']
        self.image_paths = []

    def scan_for_images(self) -> None:
        """
        Scans the directory for image files and updates the image_paths member with the paths.
        """
        try:
            for root, dirs, files in os.walk(self.directory_path):
                for file in files:
                    if any(file.lower().endswith(ext) for ext in self.supported_extensions):
                        self.image_paths.append(os.path.join(root, file))
        except Exception as e:
            print(f"Error scanning directory {self.directory_path}: {e}")

    def resize_and_convert_images_and_process(self) -> bool:
        """
        Resizes each image to at most 1500px on the longest side, sends it to OpenAI
        and renames the file with the recognized sum.

        Returns:
        - bool: True if every image was renamed.
        """
        all_ok = True
        api_key = os.getenv("OPENAI_API_KEY")
        for image_path in self.image_paths:
            try:
                with Image.open(image_path) as img:
                    original_width, original_height = img.size
                    scaling_factor = min(1, 1500 / max(original_width, original_height))
                    new_size = (int(original_width * scaling_factor), int(original_height * scaling_factor))
                    # JPEG has no alpha channel or palette
                    resized_img = img.convert("RGB").resize(new_size, Image.Resampling.LANCZOS)

                # Convert image to base64
                buffer = io.BytesIO()
                resized_img.save(buffer, format="JPEG")
                base64_encoded_img = base64.b64encode(buffer.getvalue())

                response_json = send_base64_image_to_openai(base64_encoded_img.decode('utf-8'), api_key)
                # Accessing and printing the "content"
                content = response_json['choices'][0]['message']['content']
                print(f"File: {image_path}, Content: {content}")
                # Convert the euro value to cents
                value_in_cents = self.convert_to_cents(content)
                if value_in_cents is None:
                    all_ok = False
                    continue

                # Rename the file
                self.rename_image_file(image_path, value_in_cents)

            except Exception as e:
                print(f"Error processing image {image_path}: {e}")
                all_ok = False
        return all_ok

    def convert_to_cents(self, euro_value: str) -> int | None:
        """
        Converts a euro value string to cents.

        Args:
        - euro_value (str): The euro value string in format "Euro,Cent", e.g. "10,93".

        Returns:
        - int | None: The value in cents, or None if the string has another format.
        """
        match = re.fullmatch(r"\s*(\d+),(\d{2})\s*", euro_value)
        if not match:
            print(f"Invalid euro value format: {euro_value}")
            return None
        return int(match.group(1)) * 100 + int(match.group(2))

    def rename_image_file(self, image_path: str, value_in_cents: int) -> None:
        """
        Renames the image file to include the value in cents before the file extension.

        Args:
        - image_path (str): The current path of the image file.
        - value_in_cents (int): The value in cents to include in the file name.
        """
        file_directory, file_name = os.path.split(image_path)
        file_name_without_ext, file_ext = os.path.splitext(file_name)
        new_file_name = f"{file_name_without_ext}_{value_in_cents}{file_ext}"
        new_file_path = os.path.join(file_directory, new_file_name)

        if os.path.exists(new_file_path):
            raise FileExistsError(f"Target already exists: {new_file_path}")
        os.rename(image_path, new_file_path)
        print(f"Renamed file {image_path} to {new_file_path}")

# Example usage
if __name__ == "__main__":
    directory_path = "test_images"  # Update this to the directory you want to scan
    if not os.getenv("OPENAI_API_KEY"):
        sys.exit("Error: the environment variable OPENAI_API_KEY is not set.")
    if not os.path.isdir(directory_path):
        sys.exit(f"Error: directory not found: {directory_path}")
    scanner = ImageScanner(directory_path)
    scanner.scan_for_images()
    if not scanner.image_paths:
        sys.exit(f"Error: no images found in {directory_path}")
    # check result with: https://base64.guru/converter/decode/image
    if not scanner.resize_and_convert_images_and_process():
        sys.exit(1)

# ----------------------------

# result:
# (venv) [mpetrick@marcel-precision3551 SalesSlipScanner]$ python3 salesSlipScanner.py
# File: test_images/slip2_1093.jpg, Content: 10,93
# File: test_images/slip0_7949.jpg, Content: 79,49
# File: test_images/slip1_2841.jpg, Content: 28,41
# (venv) [mpetrick@marcel-precision3551 SalesSlipScanner]$
#
# So it works :)
