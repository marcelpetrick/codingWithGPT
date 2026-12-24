# still needed? I guess not
# pip install Pillow

import os
import glob
import sys
import traceback

def detect_cat(images, yolo):
    """
    Detects if a cat exists in a given set of images using the YOLOv5 model.

    :param images: A list of image paths.
    :type images: list
    :param yolo: YOLOv5 model instance.
    :type yolo: YOLOv5
    :return: True if a cat is detected in any image, False otherwise.
    :rtype: bool
    """
    for image in images:
        print("detect_cat: image now in processing:", image)
        normPath = os.path.normpath(image)
        #print("  -> normPath: ", normPath)
        # Replace single slashes with double slashes
        double_slash_path = normPath.replace(os.sep, "//")
        #print("  -> double_slash_path: ", double_slash_path)

        results = yolo.predict(image)
        #print("results.names:", results.names)

        for result in results.xyxy:
            #print("result:", result)
            for tensor in result:
                #print("tensor:", tensor)
                class_index = int(tensor[-1].item())  # Get the class index
                class_name = results.names[class_index]  # Get the class name
                print(f"  detected object class: {class_name}")
                if class_name == "cat":
                    return True

    return False

def str_to_int(s):
    """
    Converts a string that contains a number (possibly with leading alphabetic characters) to an integer.

    :param s: The string to be converted.
    :type s: str
    :return: The converted integer and a boolean indicating success or failure.
    :rtype: tuple
    """

    # Strip leading alphabetic characters
    s = s.lstrip('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ')

    try:
        # Try to convert the string to an integer
        value = int(s)
        return value, True
    except ValueError:
        # If the conversion is not possible, return None and False
        return None, False

def get_image_paths(path, maxNumber):
    """
    Retrieves image paths from a given directory up to a maximum number.

    :param path: Directory path to search for images.
    :type path: str
    :param max_number: Maximum number of image paths to retrieve.
    :type max_number: int
    :return: List of image paths.
    :rtype: list
    """
    image_paths = []

    current_directory = os.getcwd()
    #print(f"current working directory: {current_directory}")

    # The glob.glob function returns a list of paths matching the specified pathname pattern.
    # The pattern here is "*.[jpg|gif]", which matches all .jpg and .gif files in the directory specified by path.
    all_images = sorted(glob.glob(os.path.join(path, "*.jpg")) + glob.glob(os.path.join(path, "*.gif")))
    #print("all images:", all_images)

    # Loop through the images and add paths to the image_paths list until the specified number is reached
    for image in all_images:
        # Extract the number from the image file name using os.path.basename to get the file name,
        # and then using .split and .strip to extract the number
        baseName = os.path.basename(image).split('.')[0]
        image_number, success = str_to_int(baseName)
        if success:
            #print(f"The converted value is {image_number}.")
            # Add the image path to the image_paths list if the image number is less than the specified number
            if image_number < maxNumber:
                image_paths.append(image)
        else:
            print("Error: the string does not contain a valid integer.")

    return image_paths

# result = get_image_paths("testdata//mojo", 12)
# print(f"paths: {result}")

def detect_cats(path_to_check, frames_to_process):
    """
    Detects if a cat exists in any image from a given directory using the YOLOv5 model.

    :param path_to_check: Directory path to search for images.
    :type path_to_check: str
    :param frames_to_process: Maximum number of images to process.
    :type frames_to_process: int
    :return: True if a cat is detected in any image, False otherwise.
    :rtype: bool
    """
    # step `prepare`: find all jpg images in the folder and put them up to the given number into a list
    images = get_image_paths(path_to_check, frames_to_process)
    if not images:
        raise ValueError(f"no .jpg or .gif frames below number {frames_to_process} in '{path_to_check}'")

    # Imported here, so that a missing package is reported as an error (exit code 2)
    from yolov5 import YOLOv5

    # Initialize YOLOv5 model
    yolo = YOLOv5('yolov5s.pt')

    # Check if there's a cat in any of the images
    cat_detected = detect_cat(images, yolo)

    if cat_detected:
        print("A cat was detected in one of the images.")
        return True
    else:
        print("No cat was detected in one of the images.")

    return False

import time
# taken from the caller-stub
if __name__ == "__main__":
    usage = "Usage: python3 catDetector_yolo_simplified.py <folder> <frame-number-limit>"
    if len(sys.argv) == 2 and sys.argv[1] in ("-h", "--help"):
        print(usage)
        sys.exit(0)
    if len(sys.argv) != 3:
        print(usage, file=sys.stderr)
        sys.exit(2)

    startTime = time.time()
    try:
        path_to_check = sys.argv[1]
        frames_to_process = int(sys.argv[2])
        result = detect_cats(path_to_check, frames_to_process)
    except Exception:
        # exit code 1 means "no cat", so an error needs its own code
        traceback.print_exc()
        sys.exit(2)
    endTime = time.time()
    print("Cat detection took: ", endTime - startTime, " seconds")
    sys.exit(0 if result else 1)

# test call
# python catDetector_yolo_simplified.py testdata//mojo 20
# ..
# Detected object class: cat
# A cat was detected in one of the images.
# PS C:\mpetrick\repos\codingWithGPT\catDetector_yolo>
