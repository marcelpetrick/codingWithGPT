// Visible tests for rsexpr. Run: cargo test
use rsexpr::{eval, Error};

#[test]
fn precedence() {
    assert_eq!(eval("1 + 2 * 3"), Ok(7));
    assert_eq!(eval("(1 + 2) * 3"), Ok(9));
    assert_eq!(eval("10 - 4 - 3"), Ok(3));
}

#[test]
fn division() {
    assert_eq!(eval("7 / 2"), Ok(3));
    assert_eq!(eval("1 / 0"), Err(Error::DivByZero { pos: 2 }));
}

#[test]
fn power() {
    assert_eq!(eval("2 ^ 10"), Ok(1024));
}

#[test]
fn variables() {
    assert_eq!(eval("let x = 4; x * x"), Ok(16));
    assert_eq!(eval("y"), Err(Error::UnknownVar { name: "y".into(), pos: 0 }));
}

#[test]
fn syntax_error() {
    assert_eq!(eval("(1 + 2"), Err(Error::Syntax { pos: 6 }));
}
