# Parse the given strings to a dictionary of key-value-pairs.
import ast
import json
import os
import sys
import tempfile
import unittest

def process_string_to_dict(input_string):
    # An empty line holds no data
    if not input_string.strip():
        return {}

    # Turn the text b'...' back into bytes (literal_eval does not execute code), then read the JSON
    content = ast.literal_eval(input_string.strip())
    data = json.loads(content, parse_int=str, parse_float=str)
    # parse_int and parse_float also change nested numbers, so take nested values from a plain read
    plain = json.loads(content)

    # All values are strings; non-string values keep a JSON spelling
    return {key: value if isinstance(value, str) else json.dumps(plain[key]) for key, value in data.items()}

# Just create fitting input for the "parser" coming from a text-file (quotation mark inside string-challenge).
def read_file_to_list(file_path):
    with open(file_path, 'r', encoding='utf-8') as file:
        lines = [line.rstrip('\n') for line in file]
    return lines

# combined usage as example
def test_run(file_path=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'inputFile.txt')):
    try:
        lines = read_file_to_list(file_path)
    except (OSError, UnicodeDecodeError) as error:
        sys.exit(f"Cannot read {file_path}: {error}")
    print(lines)
    for number, line in enumerate(lines, 1):
        if not line.strip():
            continue
        try:
            content = process_string_to_dict(line)
        except (ValueError, SyntaxError, TypeError, AttributeError) as error:
            sys.exit(f"{file_path}, line {number}: cannot parse ({error})")
        print(content)

# ------------------------------------------------------------------------------------------------------------------

class TestStringProcessing(unittest.TestCase):
    def test_process_string_to_dict(self):
        input_string = 'b\'{"key1": "value1",\\n\\t"key2": "value2",\\n\\t"key3": "value3"}\''
        expected_result = {'key1': 'value1', 'key2': 'value2', 'key3': 'value3'}
        result = process_string_to_dict(input_string)
        self.assertEqual(result, expected_result)

    def test_commas_quotes_numbers_and_empty_line(self):
        input_string = 'b\'{\\n\\t"text":\\t"a, \\\\"b\\\\": c",\\n\\t"number":\\t-45\\n}\''
        self.assertEqual(process_string_to_dict(input_string), {'text': 'a, "b": c', 'number': '-45'})
        self.assertEqual(process_string_to_dict(''), {})
        self.assertEqual(process_string_to_dict('b\'{"version": 24.50}\''), {'version': '24.50'})
        self.assertEqual(process_string_to_dict('b\'{"a": {"n": 1, "f": 2.5}, "l": [1,2]}\''),
                         {'a': '{"n": 1, "f": 2.5}', 'l': '[1, 2]'})

    def test_read_file_to_list(self):
        # Create a temporary file for testing
        with tempfile.TemporaryDirectory() as directory:
            file_path = os.path.join(directory, 'test_input_file.txt')
            with open(file_path, 'w', encoding='utf-8') as file:
                file.write('b\'{"key1": "value1",\\n\\t"key2": "value2",\\n\\t"key3": "value3"}\'\n')
                file.write('b\'{"key4": "value4",\\n\\t"key5": "value5",\\n\\t"key6": "value6"}\'')

            expected_result = [
                'b\'{"key1": "value1",\\n\\t"key2": "value2",\\n\\t"key3": "value3"}\'',
                'b\'{"key4": "value4",\\n\\t"key5": "value5",\\n\\t"key6": "value6"}\''
            ]
            result = read_file_to_list(file_path)
            self.assertEqual(result, expected_result)

# parse the input file, then run the unit-tests
if __name__ == '__main__':
    test_run(*sys.argv[1:2])
    unittest.main(argv=sys.argv[:1])
