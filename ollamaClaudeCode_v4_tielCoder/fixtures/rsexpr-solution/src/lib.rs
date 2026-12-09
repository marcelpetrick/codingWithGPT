//! A small expression evaluator over `i64`.
//!
//! Grammar, lowest precedence first:
//!
//! ```text
//! program  := (stmt ';')* expr          a program is zero or more statements, then one expression
//! stmt     := 'let' IDENT '=' expr       binds a variable; a later `let` may shadow an earlier one
//! expr     := additive
//! additive := mult (('+' | '-') mult)*   left-associative
//! mult     := unary (('*' | '/' | '%') unary)*   left-associative
//! unary    := '-' unary | power
//! power    := primary ('^' unary)?       right-associative: 2^3^2 == 512
//! primary  := INT | IDENT | '(' expr ')'
//! ```
//!
//! Rules:
//!
//! - `^` binds tighter than unary minus: `-2^2 == -4`, `(-2)^2 == 4`. `0^0 == 1`.
//!   A negative exponent is `Error::NegativeExponent` at the position of the `^`.
//! - All arithmetic is checked. A result that does not fit in `i64` is `Error::Overflow` at the
//!   position of the operator (for unary minus: the `-`). The evaluator never panics.
//! - `/` truncates toward zero and `%` has the sign of the left operand (as in Rust). Division or
//!   remainder by zero is `Error::DivByZero` at the position of the operator.
//! - The literal `9223372036854775808` is valid only as the direct operand of a unary minus (and not
//!   as the base of a `^`): `-9223372036854775808 == i64::MIN`. Any other literal that does not fit
//!   in `i64` is `Error::Overflow` at the position of the literal.
//! - Identifiers are `[A-Za-z_][A-Za-z0-9_]*`; `let` is a keyword. An unknown variable is
//!   `Error::UnknownVar` at the position of the identifier.
//! - Whitespace is any char for which `char::is_whitespace` is true (spaces, tabs, newlines, U+00A0, ...).
//! - Any other char is `Error::UnexpectedChar`. A token in the wrong place, or a missing token, is
//!   `Error::Syntax` at the position of that token (at the end of the input: the input length).
//! - Every position is a **char index** into the input, not a byte offset.
//! - The input is evaluated from left to right; the first error found is returned.

use std::collections::HashMap;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Error {
    Syntax { pos: usize },
    UnexpectedChar { ch: char, pos: usize },
    UnknownVar { name: String, pos: usize },
    Overflow { pos: usize },
    DivByZero { pos: usize },
    NegativeExponent { pos: usize },
}

#[derive(Debug, Clone, PartialEq)]
enum Tok {
    Int(u64),
    Ident(String),
    Let,
    Op(char),
    LParen,
    RParen,
    Assign,
    Semi,
    End,
}

const MIN_ABS: u64 = 1 << 63;

fn lex(src: &str) -> Result<Vec<(Tok, usize)>, Error> {
    let chars: Vec<char> = src.chars().collect();
    let mut out = Vec::new();
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        let start = i;
        if c.is_whitespace() {
            i += 1;
        } else if c.is_ascii_digit() {
            let mut v: u128 = 0;
            while i < chars.len() && chars[i].is_ascii_digit() {
                v = (v * 10 + chars[i].to_digit(10).unwrap() as u128).min(u128::from(u64::MAX));
                i += 1;
            }
            if v > u128::from(MIN_ABS) {
                return Err(Error::Overflow { pos: start });
            }
            out.push((Tok::Int(v as u64), start));
        } else if c.is_ascii_alphabetic() || c == '_' {
            let mut s = String::new();
            while i < chars.len() && (chars[i].is_ascii_alphanumeric() || chars[i] == '_') {
                s.push(chars[i]);
                i += 1;
            }
            out.push((if s == "let" { Tok::Let } else { Tok::Ident(s) }, start));
        } else {
            let t = match c {
                '+' | '-' | '*' | '/' | '%' | '^' => Tok::Op(c),
                '(' => Tok::LParen,
                ')' => Tok::RParen,
                '=' => Tok::Assign,
                ';' => Tok::Semi,
                _ => return Err(Error::UnexpectedChar { ch: c, pos: i }),
            };
            out.push((t, i));
            i += 1;
        }
    }
    out.push((Tok::End, chars.len()));
    Ok(out)
}

struct Parser {
    toks: Vec<(Tok, usize)>,
    i: usize,
    vars: HashMap<String, i64>,
}

impl Parser {
    fn peek(&self) -> &Tok {
        &self.toks[self.i].0
    }
    fn peek2(&self) -> &Tok {
        &self.toks[(self.i + 1).min(self.toks.len() - 1)].0
    }
    fn pos(&self) -> usize {
        self.toks[self.i].1
    }
    fn bump(&mut self) -> (Tok, usize) {
        let t = self.toks[self.i].clone();
        if self.i + 1 < self.toks.len() {
            self.i += 1;
        }
        t
    }
    fn expect(&mut self, t: Tok) -> Result<(), Error> {
        let (got, pos) = self.bump();
        if got == t { Ok(()) } else { Err(Error::Syntax { pos }) }
    }

    fn program(&mut self) -> Result<i64, Error> {
        while *self.peek() == Tok::Let {
            self.bump();
            let name = match self.bump() {
                (Tok::Ident(n), _) => n,
                (_, pos) => return Err(Error::Syntax { pos }),
            };
            self.expect(Tok::Assign)?;
            let v = self.additive()?;
            self.expect(Tok::Semi)?;
            self.vars.insert(name, v);
        }
        let v = self.additive()?;
        match self.peek() {
            Tok::End => Ok(v),
            _ => Err(Error::Syntax { pos: self.pos() }),
        }
    }

    fn additive(&mut self) -> Result<i64, Error> {
        let mut l = self.mult()?;
        while let Tok::Op(op @ ('+' | '-')) = *self.peek() {
            let (_, pos) = self.bump();
            let r = self.mult()?;
            l = if op == '+' { l.checked_add(r) } else { l.checked_sub(r) }.ok_or(Error::Overflow { pos })?;
        }
        Ok(l)
    }

    fn mult(&mut self) -> Result<i64, Error> {
        let mut l = self.unary()?;
        while let Tok::Op(op @ ('*' | '/' | '%')) = *self.peek() {
            let (_, pos) = self.bump();
            let r = self.unary()?;
            if op != '*' && r == 0 {
                return Err(Error::DivByZero { pos });
            }
            l = match op {
                '*' => l.checked_mul(r),
                '/' => l.checked_div(r),
                _ => l.checked_rem(r),
            }
            .ok_or(Error::Overflow { pos })?;
        }
        Ok(l)
    }

    fn unary(&mut self) -> Result<i64, Error> {
        if *self.peek() == Tok::Op('-') {
            let (_, pos) = self.bump();
            if *self.peek() == Tok::Int(MIN_ABS) && *self.peek2() != Tok::Op('^') {
                self.bump();
                return Ok(i64::MIN);
            }
            let v = self.unary()?;
            return v.checked_neg().ok_or(Error::Overflow { pos });
        }
        self.power()
    }

    fn power(&mut self) -> Result<i64, Error> {
        let base = self.primary()?;
        if *self.peek() != Tok::Op('^') {
            return Ok(base);
        }
        let (_, pos) = self.bump();
        let e = self.unary()?;
        if e < 0 {
            return Err(Error::NegativeExponent { pos });
        }
        match u32::try_from(e) {
            Ok(e) => base.checked_pow(e).ok_or(Error::Overflow { pos }),
            Err(_) => match base {
                0 | 1 => Ok(base),
                -1 => Ok(if e % 2 == 0 { 1 } else { -1 }),
                _ => Err(Error::Overflow { pos }),
            },
        }
    }

    fn primary(&mut self) -> Result<i64, Error> {
        match self.bump() {
            (Tok::Int(v), pos) => i64::try_from(v).map_err(|_| Error::Overflow { pos }),
            (Tok::Ident(name), pos) => self.vars.get(&name).copied().ok_or(Error::UnknownVar { name, pos }),
            (Tok::LParen, _) => {
                let v = self.additive()?;
                self.expect(Tok::RParen)?;
                Ok(v)
            }
            (_, pos) => Err(Error::Syntax { pos }),
        }
    }
}

/// Evaluates a program (see the crate documentation) and returns its value or the first error.
pub fn eval(src: &str) -> Result<i64, Error> {
    Parser { toks: lex(src)?, i: 0, vars: HashMap::new() }.program()
}
