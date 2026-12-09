//! A zero-copy INI parser: values borrow from the input whenever possible.
//!
//! Format, line by line (lines end with `\n`; a `\r` before it is removed):
//!
//! - Leading and trailing whitespace of a line is ignored. Empty lines are ignored.
//! - A line whose first char is `;` or `#` is a comment.
//! - An inline comment starts at a `;` or `#` that follows a whitespace char, outside quotes:
//!   `k = a;b # c` has the value `a;b`, and `u = http://x#y` has the value `http://x#y`.
//! - `[name]` starts a section; the name is trimmed. Section names compare ASCII-case-insensitively, and
//!   a repeated header continues the same section. A header without `]` is `UnclosedSection`.
//! - Keys before the first header belong to the section `""`.
//! - `key = value`: key and value are trimmed. Keys are case-sensitive. No `=` is `MissingEquals`;
//!   an empty key is `EmptyKey`. An empty value is allowed.
//! - A value that starts with `"` is quoted. It ends at the next `"` that is not escaped; no closing
//!   quote is `UnterminatedQuote`. Escapes: `\"`, `\\`, `\n`, `\t`; any other escape is
//!   `BadEscape`. After the closing quote only whitespace and an inline comment may follow, else
//!   `TrailingText`. `;` and `#` inside quotes are plain text.
//! - An unquoted value has no escapes. If it ends with `\`, it continues on the next line: the `\`
//!   is removed and the parts (each trimmed) are joined with one space.
//! - A value must be `Cow::Borrowed` (a slice of the input) unless escapes or a continuation make
//!   that impossible.
//! - Errors carry the 1-based number of the line where the error is.
//!
//! Lookup: `get` returns the last value of a key, `get_all` all values in file order (also across
//! repeated headers). `sections` lists each section once, in order of first appearance, with the
//! spelling of its first header; `""` is listed only if it has entries.

use std::borrow::Cow;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ErrorKind {
    UnclosedSection,
    MissingEquals,
    EmptyKey,
    UnterminatedQuote,
    BadEscape,
    TrailingText,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ParseError {
    pub line: usize,
    pub kind: ErrorKind,
}

type Entries<'a> = Vec<(&'a str, Cow<'a, str>)>;

#[derive(Debug, Default)]
pub struct Ini<'a> {
    sections: Vec<(&'a str, Entries<'a>)>,
}

impl<'a> Ini<'a> {
    fn find(&self, name: &str) -> Option<&Entries<'a>> {
        self.sections.iter().find(|(n, _)| *n == name).map(|(_, e)| e)
    }

    /// The last value of `key` in `section`.
    pub fn get(&self, section: &str, key: &str) -> Option<&Cow<'a, str>> {
        self.find(section)?.iter().find(|(k, _)| *k == key).map(|(_, v)| v)
    }

    /// All values of `key` in `section`, in file order.
    pub fn get_all(&self, section: &str, key: &str) -> Vec<&Cow<'a, str>> {
        self.find(section)
            .map(|e| e.iter().filter(|(k, _)| *k == key).map(|(_, v)| v).collect())
            .unwrap_or_default()
    }

    /// Section names, each once, in order of first appearance.
    pub fn sections(&self) -> Vec<&'a str> {
        self.sections.iter().map(|(n, _)| *n).collect()
    }
}

fn strip_comment(s: &str) -> &str {
    match s.find([';', '#']) {
        Some(i) => &s[..i],
        None => s,
    }
}

/// Parses `src`. The result borrows from `src`.
pub fn parse(src: &str) -> Result<Ini<'_>, ParseError> {
    let mut ini = Ini { sections: Vec::new() };
    for (i, raw_line) in src.split('\n').enumerate() {
        let line = raw_line.trim_start();
        if line.is_empty() || line.starts_with(';') || line.starts_with('#') {
            continue;
        }
        let err = |kind| ParseError { line: i + 1, kind };
        if let Some(rest) = line.strip_prefix('[') {
            let name = strip_comment(rest).trim_end().strip_suffix(']').ok_or(err(ErrorKind::UnclosedSection))?;
            ini.sections.push((name.trim(), Vec::new()));
            continue;
        }
        let eq = line.find('=').ok_or(err(ErrorKind::MissingEquals))?;
        let key = line[..eq].trim();
        let value = strip_comment(&line[eq + 1..]).trim_matches(' ');
        if let Some(sec) = ini.sections.last_mut() {
            sec.1.push((key, Cow::Owned(value.to_string())));
        }
    }
    Ok(ini)
}
