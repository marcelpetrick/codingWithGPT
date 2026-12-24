# idea to fix:
# * take current v1.12.7 release
# * import take the current db from TDM
# * import the given ts-files (`source`)
# * export the ts-files (`target`)
# * create program which does the matching from `source` to `target` and fixes the `target`-file
#
#-------------------------------------------
#
# translationMergerForTsFiles: helper-tool needed which can fix all open, unfinished translations with translations coming from some other input-file (not context-bound)

# load target ts-file, then check each "unfinished" string
# for each: find the string in the source-file
# replace it with translation
# save resulting file
#
#-------------------------------------------

import re
import sys
import xml.etree.ElementTree as ET

def find_unfinished_entries(target_tree):
    """
    Finds all 'unfinished' entries in a .ts file.

    :param target_tree: The ElementTree object of the target .ts file.
    :type target_tree: ET.ElementTree
    :return: A list of 'source' texts of unfinished entries.
    :rtype: list of str
    """
    unfinished_entries = []
    root = target_tree.getroot()

    for message in root.iter('message'):
        translation = message.find('translation')
        if translation is not None and translation.attrib.get('type') == 'unfinished':
            source_text = message.findtext('source')
            if source_text:
                unfinished_entries.append(source_text)

    return unfinished_entries

def update_translations(target_tree, source_tree, unfinished_entries):
    """
    Updates the translations in the target .ts file with the translations from
    the source .ts file.

    :param target_tree: The ElementTree object of the target .ts file.
    :type target_tree: ET.ElementTree
    :param source_tree: The ElementTree object of the source .ts file.
    :type source_tree: ET.ElementTree
    :param unfinished_entries: A list of 'source' texts of unfinished entries.
    :type unfinished_entries: list of str
    """
    target_root = target_tree.getroot()
    source_root = source_tree.getroot()

    for message in source_root.iter('message'):
        source_text = message.findtext('source')
        if source_text in unfinished_entries:
            translation = message.find('translation')
            # Skip empty and plural (numerusform) translations: there is no text to copy
            if (translation is not None and translation.attrib.get('type') != 'unfinished'
                    and translation.text and len(translation) == 0):
                translation_text = translation.text
                update_target_translation(target_root, source_text, translation_text)

def update_target_translation(target_root, source_text, translation_text):
    """
    Updates the unfinished translations of a specific 'source' text in the target
    .ts file and removes the 'unfinished' attribute. Finished entries stay as they are.

    :param target_root: The root element of the target .ts file.
    :type target_root: ET.Element
    :param source_text: The 'source' text of the entry to update.
    :type source_text: str
    :param translation_text: The new 'translation' text.
    :type translation_text: str
    """
    for message in target_root.iter('message'):
        if message.findtext('source') != source_text:
            continue
        translation = message.find('translation')
        if (translation is not None and translation.attrib.get('type') == 'unfinished'
                and len(translation) == 0):
            translation.text = translation_text
            del translation.attrib['type']


def write_ts_file(target_tree, file_path):
    """
    Writes the tree back to the file. ElementTree drops everything before the root
    element (XML declaration, DOCTYPE), so that part is copied from the old file.

    :param target_tree: The ElementTree object to write.
    :type target_tree: ET.ElementTree
    :param file_path: The .ts file to overwrite.
    :type file_path: str
    """
    with open(file_path, 'r', encoding='utf-8') as file:
        original = file.read()
    root_start = re.search(r'<TS[\s/>]', original)
    if root_start is None:
        raise ValueError(f"{file_path} has no <TS> element")

    content = original[:root_start.start()] + ET.tostring(target_tree.getroot(), encoding='unicode') + '\n'
    with open(file_path, 'w', encoding='utf-8') as file:
        file.write(content)


def parse_arguments(arguments):
    """
    Reads 'target=<file>' and 'source=<file>', in any order.

    :return: (target_file, source_file), or None if the arguments are wrong.
    """
    values = dict(argument.split('=', 1) for argument in arguments if '=' in argument)
    if len(arguments) != 2 or set(values) != {'target', 'source'} or not all(values.values()):
        return None
    return values['target'], values['source']


def main():
    """
    The main entry point of the script. It checks if the target and source file paths
    were given as command line arguments and if so, calls the functions to find
    unfinished entries in the target .ts file, update them with the translations from
    the source .ts file, and write the updated target .ts file back to disk.

    :return: The exit status.
    """
    files = parse_arguments(sys.argv[1:])
    if files is None:
        print("Usage: python3 translationMerger.py target=targetfile.ts source=source.ts", file=sys.stderr)
        return 2
    target_file, source_file = files

    try:
        target_tree = ET.parse(target_file)
        source_tree = ET.parse(source_file)

        unfinished_entries = find_unfinished_entries(target_tree)
        update_translations(target_tree, source_tree, unfinished_entries)

        write_ts_file(target_tree, target_file)
    except (OSError, ValueError, ET.ParseError) as error:
        print(f"Error for target {target_file}, source {source_file}: {error}", file=sys.stderr)
        return 1

    print(f"TS file {target_file} transformed successfully.")
    return 0


# call via:
# $ python3 translationMerger.py target=recipebook_en_GB.ts source=230802_XBO_Automatikprogramme_en_GB-de-en_gb-QA-C.ts
# or use the `feeder.py` script
if __name__ == "__main__":
    sys.exit(main())
