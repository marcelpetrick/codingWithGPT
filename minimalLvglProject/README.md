# minimalLvglProject

A minimal [LVGL v9](https://lvgl.io) desktop demo targeting x86 Linux (tested on Manjaro).  
Shows what the library looks like out of the box: gradient backgrounds, semi-transparent
glassmorphism card, accent-coloured buttons with glow shadows, a live status label, and a
styled slider — all in plain C with CMake.

![Demo window with a title, Accept, Cancel and Config buttons, a click counter and a slider on a dark purple background](currentState.png)

## Purpose

Reference starting point for LVGL on a Linux desktop using the SDL2 backend.  
No cross-compiler, no embedded hardware required.  Useful for prototyping UIs before
flashing to a target.

## Dependencies

| Package | Arch / Manjaro |
|---------|---------------|
| CMake ≥ 3.20 | `sudo pacman -S cmake` |
| Ninja | `sudo pacman -S ninja` |
| SDL2 | `sudo pacman -S sdl2` |
| Git | `sudo pacman -S git` |
| C compiler | `sudo pacman -S base-devel` |

CMake fetches LVGL `v9.2.2` automatically (shallow clone) into `build/`. This needs network access.

## Quick start — localPipeline.sh

```bash
bash localPipeline.sh
```

Run it from this directory. The script checks for missing packages, wipes and recreates the `build/` directory,
configures with Ninja, compiles, and launches the binary in one shot.  Use this when you
want a guaranteed clean state or after pulling changes. Each run fetches LVGL again.

## Incremental rebuild

After the first full build, skip the configure step and rebuild only changed files:

```bash
cmake --build build -- -j$(nproc)
./build/lvgl_demo
```

Or, if you only changed `main.c`:

```bash
cmake --build build --target lvgl_demo -- -j$(nproc)
./build/lvgl_demo
```

CMake/Ninja tracks dependencies automatically — only translation units that changed are
recompiled.  A single-file change typically rebuilds and links in under a second.

To force a full reconfigure (e.g. after editing `CMakeLists.txt` or `lv_conf.h`):

```bash
rm -rf build && bash localPipeline.sh
```

## Configuration

- Window size: `WIN_W` and `WIN_H` in `main.c` (800 x 480).
- LVGL features, fonts and widgets: `lv_conf.h`.
- LVGL version: `GIT_TAG` in `CMakeLists.txt`.

## Known limits

- `localPipeline.sh` works only with `pacman`. It runs `sudo pacman -S` if `cmake`, `ninja`, `git` or `sdl2` is missing.
- The screenshot shows an empty box in the click counter, where `main.c` has a `·` character.
- The screenshot shows the window title `LVGL Simulator`. The code sets `LVGL Demo`.

## Project layout

```
minimalLvglProject/
├── CMakeLists.txt      # FetchContent LVGL v9, SDL2, build target
├── lv_conf.h           # LVGL feature flags (SDL backend, fonts, widgets)
├── main.c              # UI source — everything in one file
└── localPipeline.sh    # One-shot dep-check + clean build + run
```

## License

GPLv3 — see [https://www.gnu.org/licenses/gpl-3.0.html](https://www.gnu.org/licenses/gpl-3.0.html)

Author: Marcel Petrick — mail@marcelpetrick.it
