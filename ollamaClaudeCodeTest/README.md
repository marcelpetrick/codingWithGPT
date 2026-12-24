# behavior_project

A small C11 program that is meant to show how CMake options select program behavior at build time.
It is a test project for Claude Code with a local Ollama model
(see [`ollamaClaudeCode_v0`](../ollamaClaudeCode_v0/README.md)).

**Most options have no effect.** `CMakeLists.txt` declares them, but it never passes them to the compiler.
Read "Known limits" before you use it as an example.

## Build and run

You need CMake 3.28 or newer, `make` and a C compiler.

```bash
cmake -S . -B build
cmake --build build
./build/bin/behavior
```

The program prints `[LOG]`, `[DEBUG]` and `[PERF]` lines, validates a fixed test string and copies it to a buffer.

## Options

| Option | Default | Intended effect |
|---|---|---|
| `ENABLE_LOGGING` | ON | `[LOG]` messages |
| `ENABLE_DEBUG` | OFF | `[DEBUG]` messages |
| `ENABLE_PERFORMANCE` | OFF | Time measurement with `[PERF]` output |
| `ENABLE_SECURITY` | OFF | Input length validation |
| `ENABLE_SANITIZERS` | OFF | Compiler sanitizers |
| `FLAVOR_PERFORMANCE` | OFF | Sets `ENABLE_PERFORMANCE` and `ENABLE_SECURITY` |
| `FLAVOR_SECURITY` | OFF | Sets `ENABLE_SECURITY` and `ENABLE_LOGGING` |
| `FLAVOR_DEBUG` | OFF | Sets `ENABLE_DEBUG` and `ENABLE_LOGGING` |

The options change the summary that CMake prints. To get the performance and security code paths,
pass the macros directly:

```bash
cmake -S . -B build -DCMAKE_C_FLAGS="-Wall -Wextra -DENABLE_PERFORMANCE -DENABLE_SECURITY"
cmake --build build
```

`-DCMAKE_BUILD_TYPE=Release` or `Debug` works as usual.

## Known limits

- A comment in `CMakeLists.txt` says that options become `-D` defines automatically. This is wrong:
  the file needs `target_compile_definitions()`.
- `behavior.c` tests `LOG_ENABLED` and `DEBUG_ENABLED` with `#ifdef`, but both are always defined (0 or 1).
  Thus `[LOG]` and `[DEBUG]` lines always appear. The test must be `#if`.
- `behavior.c` also tests `SEC_ENABLED` and `PERF_ENABLED` with `#ifdef`, and both are always defined (0 or 1).
  Thus the security validation and the performance code are compiled in, also when disabled.
  The default build validates the input and prints a `[PERF]` line.
- `ENABLE_SANITIZERS` is never used.
- `behavior.c` checks the macro `DEBUG_BUILD`, which `CMakeLists.txt` never sets.

For a sibling project that passes its options to the compiler, see
[`ollamaClaudeCodeTestRepeated`](../ollamaClaudeCodeTestRepeated/README.md).
