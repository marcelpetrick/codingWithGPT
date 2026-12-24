# Sales Slip Sum Extractor

Reads the total from photos of German grocery or gas sales slips with an OpenAI vision model. Then you do not have to type the sum by hand.

<img src="meme.png" alt="Meme: a man labelled Me points at a butterfly labelled OpenAI GPT4-Vision and asks: Is this computer vision?" width="400">

## Why?

I'm a lazy person. I don't want to type in the sum of my grocery shopping manually. I want to take a picture of the sales slip and let the computer do the work for me.
Just kidding. The goal was to see how well OpenAI's GPT-4 Vision can handle OCR tasks. And it's doing a great job!
To be honest: using the OpenAI API is overkill for such a task. A simple OCR library like Tesseract would be sufficient.
I spent 1 hour of time (quite good return of investment) on the development and 15 cent on OpenAI's API usage.

## Setup

You need Python 3, an OpenAI API key with billing credit, and an internet connection.

```bash
pip install -r requirements.txt
export OPENAI_API_KEY='your_api_key_here'
```

## Usage

Put the images (`.jpg`, `.png`, `.gif`) in `test_images`. **Make a copy first: the script renames them.** Run it from this directory:

```bash
python salesSlipScanner.py
```

To scan another directory, edit `directory_path` in [salesSlipScanner.py](salesSlipScanner.py). The model name (`gpt-4-vision-preview`) and the prompt are also constants in this file.

The script resizes each image to at most 1500 px on the longest side and sends it to OpenAI. It prints one result for each file, for example:

```
File: test_images/slip2_1093.jpg, Content: 10,93
File: test_images/slip0_7949.jpg, Content: 79,49
File: test_images/slip1_2841.jpg, Content: 28,41
```

The file names of the samples state the expected sum in cents. This allows a quick check of the accuracy. There are no unit tests.

## Known limits

- The script renames each image in place and appends the sum in cents: `slip.jpg` becomes `slip_1093.jpg`. Each new run appends another suffix.
- If the answer is not in the form `10,93` (for example `NaN`), the suffix is `_0`.
- The script writes `temp_resized_image.jpg` in the current directory and does not delete it.
- The script saves each image as JPEG and does not convert the color mode. The samples are `.jpg` photos.
- `.jpeg` files are ignored.
- The model name is a preview model from the time of development. Replace it if the API rejects it.
- Your slips leave your computer: the script uploads each image to OpenAI.

## License

GPL-3.0 License

## Author

Marcel Petrick - mail@marcelpetrick.it
