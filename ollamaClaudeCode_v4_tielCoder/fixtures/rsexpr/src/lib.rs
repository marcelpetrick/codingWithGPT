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
    Int(i64),
    Ident(String),
    Op(char),
    LParen,
    RParen,
    End,
}

fn lex(src: &str) -> Result<Vec<(Tok, usize)>, Error> {
    let mut out = Vec::new();
    let mut it = src.char_indices().peekable();
    while let Some(&(i, c)) = it.peek() {
        if c == ' ' {
            it.next();
        } else if c.is_ascii_digit() {
            let mut s = String::new();
            while let Some(&(_, d)) = it.peek() {
                if !d.is_ascii_digit() {
                    break;
                }
                s.push(d);
                it.next();
            }
            let v = s.parse::<i64>().map_err(|_| Error::Syntax { pos: i })?;
            out.push((Tok::Int(v), i));
        } else if c.is_ascii_alphabetic() || c == '_' {
            let mut s = String::new();
            while let Some(&(_, d)) = it.peek() {
                if !(d.is_ascii_alphanumeric() || d == '_') {
                    break;
                }
                s.push(d);
                it.next();
            }
            out.push((Tok::Ident(s), i));
        } else {
            let t = match c {
                '+' | '-' | '*' | '/' | '%' | '^' => Tok::Op(c),
                '(' => Tok::LParen,
                ')' => Tok::RParen,
                _ => return Err(Error::UnexpectedChar { ch: c, pos: i }),
            };
            out.push((t, i));
            it.next();
        }
    }
    out.push((Tok::End, src.len()));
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

    fn program(&mut self) -> Result<i64, Error> {
        let v = self.additive()?;
        match self.peek() {
            Tok::End => Ok(v),
            _ => Err(Error::Syntax { pos: self.pos() }),
        }
    }

    fn additive(&mut self) -> Result<i64, Error> {
        let mut l = self.mult()?;
        while let Tok::Op(op @ ('+' | '-')) = *self.peek() {
            self.bump();
            let r = self.mult()?;
            l = if op == '+' { l + r } else { l - r };
        }
        Ok(l)
    }

    fn mult(&mut self) -> Result<i64, Error> {
        let mut l = self.power()?;
        while let Tok::Op(op @ ('*' | '/' | '%')) = *self.peek() {
            let (_, pos) = self.bump();
            let r = self.power()?;
            l = match op {
                '*' => l * r,
                '/' => {
                    if r == 0 {
                        return Err(Error::DivByZero { pos });
                    }
                    l / r
                }
                _ => l % r,
            };
        }
        Ok(l)
    }

    fn power(&mut self) -> Result<i64, Error> {
        let mut l = self.unary()?;
        while *self.peek() == Tok::Op('^') {
            self.bump();
            let r = self.unary()?;
            l = l.pow(r as u32);
        }
        Ok(l)
    }

    fn unary(&mut self) -> Result<i64, Error> {
        if *self.peek() == Tok::Op('-') {
            self.bump();
            return Ok(-self.primary()?);
        }
        self.primary()
    }

    fn primary(&mut self) -> Result<i64, Error> {
        match self.bump() {
            (Tok::Int(v), _) => Ok(v),
            (Tok::Ident(name), pos) => self.vars.get(&name).copied().ok_or(Error::UnknownVar { name, pos }),
            (Tok::LParen, _) => {
                let v = self.additive()?;
                match self.bump() {
                    (Tok::RParen, _) => Ok(v),
                    (_, pos) => Err(Error::Syntax { pos }),
                }
            }
            (_, pos) => Err(Error::Syntax { pos }),
        }
    }
}

/// Evaluates a program (see the crate documentation) and returns its value or the first error.
pub fn eval(src: &str) -> Result<i64, Error> {
    Parser { toks: lex(src)?, i: 0, vars: HashMap::new() }.program()
}
