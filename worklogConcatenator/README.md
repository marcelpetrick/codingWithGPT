# worklogConcatenator

This script merges all Markdown files of one directory into one file. Use it to read or search a set of daily work logs in one place.

## Usage

You need Python 3. The script uses only the standard library.

```bash
python worklogConcatenator.py <directory_path>
```

The script does these steps:

1. It reads every file that ends with `.md` in the directory.
2. It sorts the files by name in descending order. Date-named logs therefore show the newest first.
3. It writes them to `concatenatedOutput.md` in the current directory.
4. It prints the number of merged files and the number of content bytes.

Each file appears in the output like this:

```text
---------------------------------------------
<file name>

<file content>
```

The script reads each file as UTF-8. If that fails, it reads the file as ISO-8859-1. To change the output name, edit the `output_file` default of `merge_markdown_files`.

## Known limits

- The script overwrites `concatenatedOutput.md` without a question.
- Do not run it from inside the input directory a second time. The old output is then also an input.
- It does not read subdirectories.
- It writes the output with the default encoding of the system.
- The byte count does not include the separators and file names.
- The usage message shows a wrong script name, `merge_markdown_files.py`.

## Original prompt

> Please write me a Python 3 program that is as Pythonic and failsafe as possible. Additionally, include all the necessary documentation and provide a requirements.txt file.
>
> I want to be able to call the Python script with a directory path as an argument. This directory will contain multiple Markdown files (all ending with .md). The program should:
>
> Retrieve the list of Markdown files in the directory.
> Sort the files in descending order by their names.
> Take the content of each file and insert it into a new file called concatenated.md. The format should be as follows:
> First, add a line of dashes like "--------------------".
> On a new line, write the name of the file whose content is being inserted.
> Add an empty newline.
> Insert the content of the file.
> Repeat the above steps for each file.
>
> At the end of the process, close all files and report:
>
> The total number of bytes that have been merged.
> The total number of files that were involved.
>
> Finally, print these details to stdout.
