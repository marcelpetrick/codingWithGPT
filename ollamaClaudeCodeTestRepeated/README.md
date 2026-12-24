# Compile-Time Configuration Demo

A small C11 project that shows how CMake options become preprocessor macros and change what a program does.
[`TASK.md`](TASK.md) holds the task that the project had to fulfil. It repeats the idea of
[`ollamaClaudeCodeTest`](../ollamaClaudeCodeTest/README.md), but here the options reach the compiler.

## Build and run

You need CMake 3.28 or newer, `make` and a C compiler.

```bash
cmake -S . -B build
cmake --build build
./build/app
```

CMake keeps option values in `build/`. Delete `build/` before you build a different variant.

## Options

| Option | Default | Macro | Effect |
|---|---|---|---|
| `ENABLE_DEBUG` | OFF | `DEBUG_BUILD` | Prints a `[DEBUG]` line; compiles with `-g -O0` |
| `ENABLE_VERBOSE` | OFF | `VERBOSE_BUILD` | Prints a `[VERBOSE]` configuration block; compiles with `-O1` |
| `ENABLE_FEATURE_A` | ON | `FEATURE_A` | Runs three counter operations |
| `ENABLE_FEATURE_B` | OFF | `FEATURE_B` | Runs four operations and prints statistics |
| `ENABLE_BOUNDS_CHECKS` | OFF | `BOUNDS_CHECKS` | Clamps test values to 0–100 and prints a warning |
| `ENABLE_ASSERTIONS` | ON | `ENABLE_ASSERTIONS` | Runs a runtime check on a test array |

If `ENABLE_DEBUG` and `ENABLE_VERBOSE` are both ON, the build mode is `DEBUG`.

Examples:

```bash
cmake -S . -B build -DENABLE_DEBUG=ON
cmake -S . -B build -DENABLE_VERBOSE=ON
cmake -S . -B build -DENABLE_FEATURE_B=ON -DENABLE_BOUNDS_CHECKS=ON
```

The effect of `ENABLE_BOUNDS_CHECKS` on the input 101:

```
  Input: 101 -> Output: 101 [NO CHECK]     # OFF
  Input: 101 -> Output: 100 [CHECKED]      # ON
```

## How it works

1. `option()` in [`CMakeLists.txt`](CMakeLists.txt) creates a cached ON/OFF variable.
2. `target_compile_definitions()` turns it into a macro. The generator expression
   `$<$<BOOL:${ENABLE_DEBUG}>:DEBUG_BUILD=1>` adds the macro only when the option is ON.
3. `#if DEBUG_BUILD` in [`src/main.c`](src/main.c) includes or removes the code.

## Build all variants

```bash
./localPipeline.sh
```

The script deletes `build/`, then configures, builds and runs ten option sets one after the other.

## Known limits

- `-DENABLE_ASSERTIONS=OFF` does not compile. `src/main.c` uses `ENABLE_ASSERTIONS` in an expression,
  but the macro is then not defined.
- `localPipeline.sh` ignores build errors (`|| true`). Variant 10 (`ENABLE_ASSERTIONS=OFF`) thus runs the
  old binary, and the script still reports success.
- `localPipeline.sh` cleans `build/` only once. Options from one variant stay active in the next ones.
- Variants 4 and 5 of the script use the same options.

The project is provided as-is for educational purposes.
