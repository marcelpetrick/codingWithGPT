# Python program to demonstrate erosion and dilation of images.
import sys

import cv2
import numpy as np


def main():
    # Reading the input image
    img = cv2.imread('20230511.png', 0)
    if img is None:
        sys.exit("Cannot read 20230511.png. Run the script from its directory.")

    # Taking a matrix of size 3 as the kernel
    kernel = np.ones((3, 3), np.uint8)

    img_erosion = cv2.erode(img, kernel, iterations=1)
    if not cv2.imwrite("erosion.png", img_erosion):
        sys.exit("Cannot write erosion.png")

    img_dilation = cv2.dilate(img_erosion, kernel, iterations=1)
    if not cv2.imwrite("dilation.png", img_dilation):
        sys.exit("Cannot write dilation.png")

    # result is not what I planned to have :/


if __name__ == "__main__":
    main()
