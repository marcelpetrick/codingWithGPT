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
        self.sections.iter().find(|(n, _)| n.eq_ignore_ascii_case(name)).map(|(_, e)| e)
    }

    /// The last value of `key` in `section`.
    pub fn get(&self, section: &str, key: &str) -> Option<&Cow<'a, str>> {
        self.find(section)?.iter().rev().find(|(k, _)| *k == key).map(|(_, v)| v)
    }

    /// All values of `key` in `section`, in file order.
    pub fn get_all(&self, section: &str, key: &str) -> Vec<&Cow<'a, str>> {
        self.find(section)
            .map(|e| e.iter().filter(|(k, _)| *k == key).map(|(_, v)| v).collect())
            .unwrap_or_default()
    }

    /// Section names, each once, in order of first appearance.
    pub fn sections(&self) -> Vec<&'a str> {
        self.sections.iter().filter(|(n, e)| !(n.is_empty() && e.is_empty())).map(|(n, _)| *n).collect()
    }
}

fn strip_comment(s: &str) -> &str {
    let mut prev_ws = false;
    for (i, c) in s.char_indices() {
        if (c == ';' || c == '#') && prev_ws {
            return &s[..i];
        }
        prev_ws = c.is_whitespace();
    }
    s
}

fn parse_quoted(raw: &str) -> Result<Cow<'_, str>, ErrorKind> {
    let inner = &raw[1..];
    let mut owned: Option<String> = None;
    let mut it = inner.char_indices();
    let mut end = None;
    while let Some((j, c)) = it.next() {
        match c {
            '"' => {
                end = Some(j);
                break;
            }
            '\\' => {
                let (_, e) = it.next().ok_or(ErrorKind::UnterminatedQuote)?;
                let r = match e {
                    '"' => '"',
                    '\\' => '\\',
                    'n' => '\n',
                    't' => '\t',
                    _ => return Err(ErrorKind::BadEscape),
                };
                owned.get_or_insert_with(|| inner[..j].to_string()).push(r);
            }
            _ => {
                if let Some(s) = owned.as_mut() {
                    s.push(c);
                }
            }
        }
    }
    let end = end.ok_or(ErrorKind::UnterminatedQuote)?;
    let after = inner[end + 1..].trim_start();
    if !(after.is_empty() || after.starts_with(';') || after.starts_with('#')) {
        return Err(ErrorKind::TrailingText);
    }
    Ok(match owned {
        Some(s) => Cow::Owned(s),
        None => Cow::Borrowed(&inner[..end]),
    })
}

fn join(s: &mut String, part: &str) {
    if !part.is_empty() {
        if !s.is_empty() {
            s.push(' ');
        }
        s.push_str(part);
    }
}

/// Parses `src`. The result borrows from `src`.
pub fn parse(src: &str) -> Result<Ini<'_>, ParseError> {
    let mut ini = Ini { sections: vec![("", Vec::new())] };
    let mut cur = 0;
    let lines: Vec<&str> = src.split('\n').map(|l| l.strip_suffix('\r').unwrap_or(l)).collect();
    let mut i = 0;
    while i < lines.len() {
        let lineno = i + 1;
        let line = lines[i].trim();
        i += 1;
        if line.is_empty() || line.starts_with(';') || line.starts_with('#') {
            continue;
        }
        let err = |kind| ParseError { line: lineno, kind };
        if let Some(rest) = line.strip_prefix('[') {
            let name = strip_comment(rest).trim_end().strip_suffix(']').ok_or(err(ErrorKind::UnclosedSection))?.trim();
            cur = match ini.sections.iter().position(|(n, _)| n.eq_ignore_ascii_case(name)) {
                Some(p) => p,
                None => {
                    ini.sections.push((name, Vec::new()));
                    ini.sections.len() - 1
                }
            };
            continue;
        }
        let eq = line.find('=').ok_or(err(ErrorKind::MissingEquals))?;
        let key = line[..eq].trim();
        if key.is_empty() {
            return Err(err(ErrorKind::EmptyKey));
        }
        let raw = line[eq + 1..].trim();
        let value = if raw.starts_with('"') {
            parse_quoted(raw).map_err(err)?
        } else {
            let v = strip_comment(raw).trim_end();
            match v.strip_suffix('\\') {
                None => Cow::Borrowed(v),
                Some(first) => {
                    let mut s = String::new();
                    join(&mut s, first.trim_end());
                    while i < lines.len() {
                        let next = strip_comment(lines[i].trim()).trim_end();
                        i += 1;
                        match next.strip_suffix('\\') {
                            Some(p) => join(&mut s, p.trim_end()),
                            None => {
                                join(&mut s, next);
                                break;
                            }
                        }
                    }
                    Cow::Owned(s)
                }
            }
        };
        ini.sections[cur].1.push((key, value));
    }
    Ok(ini)
}
