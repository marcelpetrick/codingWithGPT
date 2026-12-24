import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path
from unittest import mock

import translationMerger

HEADER = '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE TS>\n'


def ts(*messages):
    body = ''.join(f'<message><source>{source}</source>{translation}</message>\n'
                   for source, translation in messages)
    return f'{HEADER}<TS version="2.1" language="en_GB">\n<context>\n{body}</context>\n</TS>\n'


class MergeTest(unittest.TestCase):
    def test_keeps_header_and_fills_only_unfinished_entries(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory, 'target=1.ts')
            source = Path(directory, 'source.ts')
            target.write_text(ts(('Hallo', '<translation type="unfinished"></translation>'),
                                 ('Hallo', '<translation>Hi</translation>')), encoding='utf-8')
            source.write_text(ts(('Hallo', '<translation>Hello</translation>')), encoding='utf-8')

            arguments = ['translationMerger.py', f'source={source}', f'target={target}']
            with mock.patch.object(sys, 'argv', arguments):
                self.assertEqual(translationMerger.main(), 0)

            self.assertTrue(target.read_text(encoding='utf-8').startswith(HEADER + '<TS version="2.1"'))
            translations = ET.parse(target).getroot().findall('.//translation')
            self.assertEqual([(t.text, t.get('type')) for t in translations],
                             [('Hello', None), ('Hi', None)])


if __name__ == '__main__':
    unittest.main()
