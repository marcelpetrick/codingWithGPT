# repoSpellCheck

Finds typos in a GitHub repository. The script makes a shallow clone, runs `codespell -w` on it, and reports the files that changed.

Results from scans of well-known repositories are in [targets.md](targets.md). Raw hit counts include many false positives, so review each diff.

## Run

You need Python 3, `git` and `codespell` in `PATH`.

```bash
python3 main.py repo=https://github.com/gemforce-team/wGemCombiner keep=1
```

Use `keep=1` to keep the clone and inspect the fixes. Without it, the script deletes the clone and the fixes.

| Argument | Default | Meaning |
| --- | --- | --- |
| `repo` | required | GitHub repository, as HTTPS URL, SSH form or `github.com/owner/name` |
| `path` | `.` | Existing directory in which the script creates `codespell-run-*` |
| `branch` | default branch | Branch to clone |
| `depth` | `1` | Clone depth |
| `keep` | off | Keep the clone |
| `keep_on_error` | on | Keep the clone after a timeout or a different error |
| `save_json` | off | Write a JSON summary; a relative path starts at `path` |
| `codespell` | `codespell -i 3 -w --interactive 0 --skip="*.json"` | Command to run; it must start with `codespell` |
| `timeout` | `10` | Seconds for each `codespell` process; increase it for large repositories |
| `jobs` | CPU count | Maximum parallel processes |
| `chunk_size` | `250` | Files for each parallel process |

The exit code is 0 for success, 2 for bad arguments or missing tools, and 1 for timeouts and other errors. An invalid `codespell=` command gives exit code 1. Typos that `codespell` cannot fix are not an error.

If the command has no target, the script gives the tracked files to parallel `codespell` processes. If it has a target, such as `codespell -w src`, the script starts one process.

Run the offline tests with `python3 -m unittest test_main`.

## Check results

Here we see a typo in `dimensions`. Run `git diff` in the kept clone:

```bash
git diff WGemCombiner/NativeMethods.cs | cat
```

```diff
-        public static extern bool GetClientRect(IntPtr hWnd, out Rectangle lpRect); // grab the demensions of the window
+        public static extern bool GetClientRect(IntPtr hWnd, out Rectangle lpRect); // grab the dimensions of the window
```

## Known limits

- In parallel runs, `--skip` does not match a file or directory name alone. Use a pattern such as `*/name.txt` or `*/node_modules/*`, or add the target `.`.
- `-i 3` in the default command has no effect, because `--interactive 0` is the same option and comes later.
- The clone contains symlinks as small text files, so that `codespell -w` cannot change files outside the clone.
- Only GitHub repositories are accepted.

## Ideas for later

- Confirm that the hits are real typos, not false positives (maybe exclude more unusual files).
- If something is found, report "yes, fix this".
- Then prepare the change as a commit with a proper message.
- If this works, push to the proper repository and open a PR.

More ideas are in [TODO.md](TODO.md).
