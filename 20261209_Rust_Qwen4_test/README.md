# rstop — a btop-like system monitor in Rust

[![CI](https://github.com/marcelpetrick/codingWithGPT/actions/workflows/rstop.yml/badge.svg)](https://github.com/marcelpetrick/codingWithGPT/actions/workflows/rstop.yml)
[![rstop release](https://img.shields.io/github/v/tag/marcelpetrick/codingWithGPT?filter=v0.4*&label=release)](https://github.com/marcelpetrick/codingWithGPT/releases)
[![license: GPL-3.0-or-later](https://img.shields.io/badge/license-GPLv3-blue)](LICENSE)
[![rust 1.100, edition 2024](https://img.shields.io/badge/rust-1.100%20edition%202024-orange)](https://doc.rust-lang.org/edition-guide/rust-2024/index.html)
[![lines 99.1%](https://img.shields.io/badge/lines-99.1%25-brightgreen)](docs/maintenance-deferrals.md)
[![branches floor 85%](https://img.shields.io/badge/branches-%E2%89%A585%25-yellow)](docs/maintenance-deferrals.md)

rstop shows CPU, memory, network, disk, GPU and processes in one terminal box.
It works in any terminal: zsh on KDE, ssh, a container. No daemon, no config
required: it reads /proc and /sys directly.

![rstop running in Konsole on KDE](docs/screenshot.png)

## What it shows

- CPU: total usage, a history graph, one bar per core, frequency, temperature,
  load average, process count, uptime.
- Memory: one row per category with a bar (Total, Used, Available, Cached,
  Buffers, Swap), plus a history graph.
- Network: receive and transmit sparklines plus rates per interface.
- Disk: space per mount plus read and write rates.
- GPU: utilization and VRAM when a GPU is visible (sysinfo, nvidia-smi, amdgpu).
- Processes: sortable table (CPU, MEM, PID, NAME), search, kill, tree view.

Seven palettes ship built in: default, btop, dracula, tokyo-night, nord, ocean,
mono. Press `c` to cycle them.

## Run it

```sh
cargo run --release          # build and open the monitor
cargo run                   # debug build
./target/debug/rstop --selftest   # one text sample, no terminal needed
./target/debug/rstop --config path/to/config.toml
```

Install the binary and the shell glue:

```sh
./install.sh                # copies to ~/.local/bin and ~/.local/share
./install.sh --prefix DIR   # copies to DIR/bin and DIR/share
```

The script builds the release binary first. If zsh is installed, it also adds
the completion lines for the chosen prefix to `~/.zshrc` once. It does not change
existing lines. If you change the prefix later, correct the path by hand.

The build needs Rust 1.100.1, which `rust-toolchain.toml` pins.

## Keys

| Key | Action |
|-----|--------|
| q, Esc | quit |
| j, k, Up, Down | move the selection |
| PageUp, PageDown | page the process table |
| g, G | first or last row |
| mouse wheel | move the selection, only if the terminal sends the wheel as arrow keys (alternate scroll) |
| m | cycle the sort: CPU, MEM, PID, NAME |
| t | toggle the process tree |
| / | search process names; Enter keeps, Esc clears |
| d, F9 | kill the selected process after y/n confirm |
| +, - | faster or slower refresh |
| c | cycle the theme: default, btop, dracula, tokyo-night, nord, ocean, mono |
| ?, h | show or hide the full help line |

Search filters the process list. In tree view the tree is rebuilt over the
filtered list, so a match whose parent is filtered out becomes a root.

## Config

The config file lives at `$XDG_CONFIG_HOME/rstop/config.toml` or
`$HOME/.config/rstop/config.toml`. Every field is optional:

```toml
update_ms = 1000
show_gpu = true
show_network = true
show_disk = true
proc_sort = "cpu"          # cpu | mem | pid | name
theme = "default"          # default | btop | dracula | tokyo-night | nord | ocean | mono

[colors]
accent = "#50c8ff"         # optional overrides by name
```

## Development

The quality gate also needs `cargo-llvm-cov`, `cargo-audit` and `python3`. Install them first.

`./localPipeline.sh` runs the full quality gate: fmt, clippy (deny warnings),
coverage (lines ≥ 99%, functions ≥ 95%, branches ≥ 85%), license headers, CLI
smoke, cargo audit. CI runs exactly this script: `.github/workflows/rstop.yml`.
The branch floor is not 99% because 13 branch directions read real hardware
(the sysinfo GPU list, thermal sensors, the battery) that CI runners do not
have; the owner approved the pinned floor on 2026-12-10, recorded as DEF-001
in `docs/maintenance-deferrals.md`. Coverage badges show the last verified
measurement and are refreshed each maintenance cycle. Mutation testing ran in
three manual rounds (87% score, `docs/review_20261209.md`); the owner excluded
a CI mutation gate from this cycle (DEF-002).

Supported target: x86_64-unknown-linux-gnu. A version tag builds and publishes
the release through `.github/workflows/rstop-release.yml`: binary tarball,
SHA-256 checksums, CycloneDX SBOM and a changelog, never from a dev machine.

Architecture: the data layer sits behind a `Source` trait, so tests drive the
whole app with fake samples and a scripted event source. The UI is pure render
functions over the app state. `--selftest` prints one real sample without a
terminal, which is how CI smoke-tests the real system path. See
[docs/architecture.md](docs/architecture.md) for the C4 views.

## License

GPL-3.0-or-later. See [LICENSE](LICENSE) and the SPDX headers in every source
file.