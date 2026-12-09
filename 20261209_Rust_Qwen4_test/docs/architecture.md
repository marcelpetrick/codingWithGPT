# Architecture: rstop

Purpose: show the structure of rstop at two C4 levels and map each piece to its
tests. Diagrams are Mermaid; GitHub renders them.

## System context (C4 level 1)

Scope: one user, one terminal, one machine. rstop reads the kernel interfaces
and draws a TUI. It writes nothing except an optional kill signal.

```mermaid
C4Context
  title rstop system context
  Person(owner, "Owner", "Uses rstop in a terminal: zsh on KDE, ssh, container")
  System(rstop, "rstop", "Terminal system monitor: CPU, memory, network, disk, GPU, processes")
  SystemDb_Ext(kernel, "/proc and /sys", "Kernel interfaces: meminfo, cpuinfo, diskstats, thermal, DRM")
  SystemDb_Ext(sysinfo, "sysinfo crate", "Processes, networks, disks, components, GPUs")
  SystemExt_Ext(nvidia, "nvidia-smi", "Optional GPU vendor tool")
  Rel(owner, rstop, "Uses", "keyboard, mouse wheel")
  Rel(rstop, kernel, "Reads")
  Rel(rstop, sysinfo, "Reads")
  Rel(rstop, nvidia, "Runs when present")
```

## Container view (C4 level 2)

Scope: the crates and modules inside the binary and what each owns.

```mermaid
C4Container
  title rstop container view
  Container(binary, "rstop binary", "Rust", "CLI, terminal setup, event loop")
  Container(source, "system module", "Rust", "Source trait: RealSource (sysinfo, /proc, /sys), FakeSource for tests")
  Container(state, "app module", "Rust", "State machine: histories, sort, search, tree, kill, interval")
  Container(ui, "ui module", "Rust", "Pure render: layout, blocks, graphs, table, help bar")
  Container(config, "config module", "Rust", "TOML config, XDG paths, clamped values")
  Container(theme, "theme module", "Rust", "Palettes: semantic slots, overrides")
  Rel(binary, source, "Samples through the Source trait")
  Rel(binary, state, "Folds samples into state")
  Rel(binary, ui, "Renders state")
  Rel(state, config, "Reads update_ms, sort, theme")
  Rel(ui, theme, "Colors by semantic slot")
  Rel(binary, config, "Loads")
```

## Test map

| Piece | Tests |
|-------|-------|
| format | src/format.rs unit tests |
| theme | src/theme.rs unit tests: names, thresholds, overrides |
| config | src/config.rs unit tests: defaults, clamp, missing file, bad TOML |
| system parsers | src/system/procfs.rs unit tests: garbage input, missing dirs |
| source trait | src/system/fake.rs FakeSource drives app and UI tests |
| app state | src/app.rs unit tests: keys, modes, rates, tree, cycles |
| ui render | src/ui/mod.rs unit tests: TestBackend screens, tiny terminals |
| CLI and loop | src/run.rs unit tests: scripted events; tests/cli.rs: built binary |