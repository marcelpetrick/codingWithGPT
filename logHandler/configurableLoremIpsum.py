# Write me a python program, which generates output for stdout. It should be called "configurableLoremIpsum".
# Start-able with "python configurableLoremIpsum.py --rate=10 --line=1024" and then print out 1024 characters every
# 10 milliseconds. Until interrupted. Without parameters it uses the defaults (100 ms, 1024 characters).
#
# Write program with class and sphinx documentation and comments. also take care of pep8.

import argparse
import os
import sys
import time

class ConfigurableLoremIpsum:
    """Class to generate and output Lorem Ipsum text at a configurable rate and length.

    Attributes:
        rate (int): The rate at which the text should be output, in milliseconds.
        line_length (int): The length of the text to be generated, in characters.

    Methods:
        generate_text(): Generates Lorem Ipsum text of the specified length.
        output_text(): Outputs the generated text at the specified rate.
    """

    def __init__(self, rate, line_length):
        """Initializes ConfigurableLoremIpsum with the specified rate and line_length."""
        self.rate = rate
        self.line_length = line_length

    def generate_text(self):
        """Generates Lorem Ipsum text of the specified length.

        Returns:
            str: The generated Lorem Ipsum text.
        """
        lorem_ipsum = ("Lorem ipsum dolor sit amet, consectetur adipiscing elit, "
                       "sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.")
        return (lorem_ipsum * (self.line_length // len(lorem_ipsum) + 1))[:self.line_length]

    def output_text(self):
        """Outputs the generated text at the specified rate."""
        while True:
            print(self.generate_text())
            time.sleep(self.rate / 1000.0)

def main():
    parser = argparse.ArgumentParser(description="Generate and output Lorem Ipsum text at a configurable rate and length.")
    parser.add_argument('--rate', type=int, help='Rate at which text should be output, in milliseconds.', default=100)
    parser.add_argument('--line', type=int, help='Length of the text to be generated, in characters.', default=1024)

    args = parser.parse_args()

    if args.rate < 0 or args.line < 0:
        parser.error("--rate and --line must not be negative")

    lorem_generator = ConfigurableLoremIpsum(args.rate, args.line)
    try:
        lorem_generator.output_text()
    except KeyboardInterrupt:
        sys.exit(130)
    except BrokenPipeError:
        # The reader has gone. Stop the final flush from failing again.
        os.dup2(os.open(os.devnull, os.O_WRONLY), sys.stdout.fileno())

if __name__ == "__main__":
    main()

# usage:
# python configurableLoremIpsum.py --rate=500 --line=1024
