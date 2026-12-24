# task is to create a script, which can ingest infinitely long text-files (..)
# and give me a summarization.
# prompt should be variable: based on how i want to query the text.

from pathlib import Path

from langchain_community.document_loaders import TextLoader


def main():
    # Load text data from a file using TextLoader
    loader = TextLoader(str(Path(__file__).parent / "sample.txt"))
    loader.load()


if __name__ == "__main__":
    main()
