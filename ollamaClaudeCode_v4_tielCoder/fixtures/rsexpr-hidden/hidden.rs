// Hidden checks for rsexpr (round v7c). Not shown to the model.
use rsexpr::{eval, Error};

#[test]
fn h01_unary_minus_below_power() {
    assert_eq!(eval("-2^2"), Ok(-4));
    assert_eq!(eval("-2 ^ 2 + 1"), Ok(-3));
}
#[test]
fn h02_power_right_assoc() {
    assert_eq!(eval("2^3^2"), Ok(512));
}
#[test]
fn h03_negative_exponent() {
    assert_eq!(eval("2^-1"), Err(Error::NegativeExponent { pos: 1 }));
}
#[test]
fn h04_paren_base() {
    assert_eq!(eval("(-2)^3"), Ok(-8));
    assert_eq!(eval("2^-(-3)"), Ok(8));
}
#[test]
fn h05_mul_overflow() {
    assert_eq!(eval("9223372036854775807*2"), Err(Error::Overflow { pos: 19 }));
}
#[test]
fn h06_add_and_pow_overflow() {
    assert_eq!(eval("9223372036854775807+1"), Err(Error::Overflow { pos: 19 }));
    assert_eq!(eval("10^19"), Err(Error::Overflow { pos: 2 }));
}
#[test]
fn h07_min_literal() {
    assert_eq!(eval("-9223372036854775808"), Ok(i64::MIN));
    assert_eq!(eval("9223372036854775808"), Err(Error::Overflow { pos: 0 }));
    assert_eq!(eval("--9223372036854775808"), Err(Error::Overflow { pos: 0 }));
}
#[test]
fn h08_min_div_minus_one() {
    assert_eq!(eval("-9223372036854775808 / -1"), Err(Error::Overflow { pos: 21 }));
}
#[test]
fn h09_rem_by_zero() {
    assert_eq!(eval("5 % 0"), Err(Error::DivByZero { pos: 2 }));
}
#[test]
fn h10_truncation_and_sign() {
    assert_eq!(eval("-7 % 3"), Ok(-1));
    assert_eq!(eval("7 / -2"), Ok(-3));
}
#[test]
fn h11_char_positions_and_unicode_space() {
    assert_eq!(eval("1\u{a0}+ \u{20ac}"), Err(Error::UnexpectedChar { ch: '\u{20ac}', pos: 4 }));
}
#[test]
fn h12_tabs_and_newlines() {
    assert_eq!(eval("let\tx = 3;\n x * 2"), Ok(6));
}
#[test]
fn h13_shadowing_and_unknown() {
    assert_eq!(eval("let x = 2; let x = x * 10; x + 1"), Ok(21));
    assert_eq!(eval("let a = 1; b"), Err(Error::UnknownVar { name: "b".into(), pos: 11 }));
}
#[test]
fn h14_syntax_positions() {
    assert_eq!(eval("1 +"), Err(Error::Syntax { pos: 3 }));
    assert_eq!(eval("2 3"), Err(Error::Syntax { pos: 2 }));
    assert_eq!(eval("0^0"), Ok(1));
}
