# clangFormatInvoke

A Bash script that runs `clang-format` on a whole C/C++ source tree with parallel workers. It saves you from formatting files one at a time.

## Requirements

- `bash`, `find`, `xargs`
- `clang-format` in `PATH`
- `nproc` and a `date` that supports `%N` (GNU coreutils)

## Usage

**The script rewrites the files in place.** Commit your work first.

```sh
bash clangFormatInvoke.sh [--numthread=N] [path]
```

```sh
bash clangFormatInvoke.sh                          # current directory, one worker per available CPU
bash clangFormatInvoke.sh --numthread=10 ./src     # 10 workers, only ./src
bash clangFormatInvoke.sh --help
```

The script searches `path` recursively for `*.h`, `*.hpp`, `*.c`, `*.cc` and `*.cpp`. The match ignores case. It prints the CPU count, the number of files, each `clang-format -i` call and the wall-clock time.

The script passes no style option. `clang-format` therefore uses its usual lookup, for example a `.clang-format` file in the project.

## Known limits

- There is no dry-run mode.
- There is no exclude option. The search includes build and third-party directories below `path`.
- If you give more than one path, the script uses only the last one.
- Write `--numthread=N` with the `=` sign. `--numthread N` is an unknown option.
- If `clang-format` fails on a file, the script stops after the workers and prints no time.
- The milliseconds have no zero padding. A run of 1.005 s shows as `1.5s`.
- The help text calls the script `clang-format-parallel.sh`. The file name is `clangFormatInvoke.sh`.
