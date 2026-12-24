# Null pointer dereference found by static analysis

A small C++ example with a deliberate bug. It shows that a simple static analysis tool finds a possible null pointer dereference before the program runs.

`main.cpp` passes `nullptr` to `printLength()`, which reads through the pointer without a check.

## Usage

Requirements: Cppcheck, and a C++11 compiler if you want to see the crash.

```bash
cppcheck --enable=all main.cpp
```

```bash
g++ main.cpp -o nullptrDeref
./nullptrDeref   # crashes on purpose
```

## Result

![Cppcheck GUI with three findings for main.cpp, the null pointer warning selected and line 6 highlighted](staticCodeanalysis.png)

| Line | Severity | Id | Summary |
|---|---|---|---|
| 1 | information | `missingIncludeSystem` | Include file `<iostream>` not found |
| 6 | warning | `nullPointer` (CWE 476) | Possible null pointer dereference: `str` |
| 8 | error | `nullPointerArithmetic` | Pointer addition with NULL pointer |
