// Hidden checks for rsini (round v7c). Not shown to the model.
use rsini::{parse, ErrorKind, ParseError};
use std::borrow::Cow;

fn borrowed_from(src: &str, v: &Cow<'_, str>) -> bool {
    match v {
        Cow::Borrowed(s) => {
            let (a, b) = (src.as_ptr() as usize, s.as_ptr() as usize);
            b >= a && b + s.len() <= a + src.len()
        }
        Cow::Owned(_) => false,
    }
}

#[test]
fn h01_plain_value_is_borrowed() {
    let src = "[server]\nhost = example.org\n";
    let ini = parse(src).unwrap();
    let v = ini.get("server", "host").unwrap();
    assert_eq!(v, "example.org");
    assert!(borrowed_from(src, v));
}
#[test]
fn h02_quoted_without_escape_is_borrowed() {
    let src = "[a]\nk = \"a ; b\"   # c\n";
    let ini = parse(src).unwrap();
    let v = ini.get("a", "k").unwrap();
    assert_eq!(v, "a ; b");
    assert!(borrowed_from(src, v));
}
#[test]
fn h03_escapes() {
    let ini = parse("[a]\nk = \"say \\\"hi\\\"\\n\\tx \\\\\"\n").unwrap();
    assert_eq!(ini.get("a", "k").unwrap(), "say \"hi\"\n\tx \\");
}
#[test]
fn h04_bad_escape() {
    assert_eq!(parse("[a]\n\nk = \"a\\qb\"\n").unwrap_err(), ParseError { line: 3, kind: ErrorKind::BadEscape });
}
#[test]
fn h05_unterminated_and_trailing() {
    assert_eq!(parse("[a]\nk = \"abc\n").unwrap_err(), ParseError { line: 2, kind: ErrorKind::UnterminatedQuote });
    assert_eq!(parse("[a]\nk = \"abc\" def\n").unwrap_err(), ParseError { line: 2, kind: ErrorKind::TrailingText });
}
#[test]
fn h06_continuation() {
    let ini = parse("[a]\nk = one \\\n    two\\\n three\nz = 1\n").unwrap();
    assert_eq!(ini.get("a", "k").unwrap(), "one two three");
    assert_eq!(ini.get("a", "z").unwrap(), "1");
}
#[test]
fn h07_crlf() {
    let src = "[a]\r\nk = v\r\n";
    let ini = parse(src).unwrap();
    let v = ini.get("a", "k").unwrap();
    assert_eq!(v, "v");
    assert!(borrowed_from(src, v));
}
#[test]
fn h08_sections_case_insensitive() {
    let ini = parse("[Server]\nA=1\n[SERVER]\nB=2\n").unwrap();
    assert_eq!(ini.get("server", "A").unwrap(), "1");
    assert_eq!(ini.get("sErVeR", "B").unwrap(), "2");
    assert_eq!(ini.sections(), vec!["Server"]);
}
#[test]
fn h09_keys_case_sensitive() {
    let ini = parse("[S]\nKey=1\n").unwrap();
    assert_eq!(ini.get("s", "Key").unwrap(), "1");
    assert!(ini.get("s", "key").is_none());
}
#[test]
fn h10_duplicates() {
    let ini = parse("[a]\nk=1\nk=2\n[b]\nk=x\n[A]\nk=3\n").unwrap();
    assert_eq!(ini.get("a", "k").unwrap(), "3");
    let all: Vec<&str> = ini.get_all("a", "k").into_iter().map(|v| v.as_ref()).collect();
    assert_eq!(all, vec!["1", "2", "3"]);
}
#[test]
fn h11_global_section() {
    let ini = parse("x = 1\n[a]\ny=2\n").unwrap();
    assert_eq!(ini.get("", "x").unwrap(), "1");
    assert_eq!(ini.sections(), vec!["", "a"]);
    let ini = parse("[a]\ny=2\n").unwrap();
    assert_eq!(ini.sections(), vec!["a"]);
}
#[test]
fn h12_inline_comment_needs_whitespace() {
    let ini = parse("[a]\nk = a;b # c\nu = http://x#frag\n").unwrap();
    assert_eq!(ini.get("a", "k").unwrap(), "a;b");
    assert_eq!(ini.get("a", "u").unwrap(), "http://x#frag");
}
#[test]
fn h13_empty_value_and_empty_key() {
    let src = "[a]\nk =\n";
    let ini = parse(src).unwrap();
    assert_eq!(ini.get("a", "k").unwrap(), "");
    assert_eq!(parse("[a]\n = v\n").unwrap_err(), ParseError { line: 2, kind: ErrorKind::EmptyKey });
}
#[test]
fn h14_line_numbers_after_continuation() {
    assert_eq!(parse("; c\n\n[a]\nk = 1 \\\n 2\nbad\n").unwrap_err(), ParseError { line: 6, kind: ErrorKind::MissingEquals });
}
