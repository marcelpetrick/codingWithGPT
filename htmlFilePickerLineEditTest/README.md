# htmlFilePickerLineEditTest

A one-page HTML test: a file picker writes the name of the selected file into a text field, and you can then edit that text.

## Usage

Open [`indext.htm`](indext.htm) in a web browser. There is nothing to install or build.

1. Select a file.
2. Edit the name in the text field, if necessary.

## Known limits

- An edit changes only the text field. It does not rename the file.
- The page does not store or send the text. Each edit only writes a message to the browser console.
- The change handler does not check for an empty selection. If the browser reports one, the script raises an error.
