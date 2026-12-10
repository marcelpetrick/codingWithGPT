# rstop — a btop-like system monitor in Rust

[![CI](https://github.com/marcelpetrick/codingWithGPT/actions/workflows/rstop.yml/badge.svg)](https://github.com/marcelpetrick/codingWithGPT/actions/workflows/rstop.yml)
[![license: GPL-3.0-or-later](https://img.shields.io/badge/license-GPLv3-blue)](LICENSE)
[![rust 1.100, edition 2024](https://img.shields.io/badge/rust-1.100%20edition%202024-orange)](https://doc.rust-lang.org/edition/edition-2024.html)

rstop shows CPU, memory, network, disk, GPU and processes in one terminal box.
It works in any terminal: zsh on KDE, ssh, a container. No daemon, no config
required: it reads /proc and /sys directly.

![rstop running in Konsole on KDE](docs/screenshot.png)

## What it shows

- CPU: total usage, a history graph, one bar per core, frequency, temperature,
  load average, process count, uptime.
- Memory: a history graph plus RAM and swap gauges, available memory, buffers
  and cache.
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
```

## Keys

| Key | Action |
|-----|--------|
| q, Esc | quit |
| j, k, Up, Down | move the selection |
| PageUp, PageDown | page the process table |
| g, G | first or last row |
| mouse wheel | move the selection |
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

`./localPipeline.sh` runs the full quality gate: fmt, clippy (deny warnings),
coverage (lines and functions at 95% or better, branches reported), license
headers, CLI smoke, cargo audit. CI runs exactly this script:
`.github/workflows/rstop.yml`.

Architecture: the data layer sits behind a `Source` trait, so tests drive the
whole app with fake samples and a scripted event source. The UI is pure render
functions over the app state. `--selftest` prints one real sample without a
terminal, which is how CI smoke-tests the real system path. See
[docs/architecture.md](docs/architecture.md) for the C4 views.

## License

GPL-3.0-or-later. See [LICENSE](LICENSE) and the SPDX headers in every source
file.