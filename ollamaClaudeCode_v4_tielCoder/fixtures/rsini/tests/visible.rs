// Visible tests for rsini. Run: cargo test
use rsini::{parse, ErrorKind, ParseError};

#[test]
fn basic() {
    let ini = parse("[server]\nhost = example.org\nport=8080\n").unwrap();
    assert_eq!(ini.get("server", "host").unwrap(), "example.org");
    assert_eq!(ini.get("server", "port").unwrap(), "8080");
    assert!(ini.get("server", "user").is_none());
}

#[test]
fn comments() {
    let ini = parse("; top\n# also\n[a]\nk = v ; note\n").unwrap();
    assert_eq!(ini.get("a", "k").unwrap(), "v");
}

#[test]
fn quoted_value() {
    let ini = parse("[a]\nmsg = \"hello ; world\"\n").unwrap();
    assert_eq!(ini.get("a", "msg").unwrap(), "hello ; world");
}

#[test]
fn errors() {
    assert_eq!(parse("[a\n").unwrap_err(), ParseError { line: 1, kind: ErrorKind::UnclosedSection });
    assert_eq!(parse("[a]\nnovalue\n").unwrap_err(), ParseError { line: 2, kind: ErrorKind::MissingEquals });
}
