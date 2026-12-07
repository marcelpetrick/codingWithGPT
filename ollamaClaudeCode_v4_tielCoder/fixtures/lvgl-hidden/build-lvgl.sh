#!/usr/bin/env bash
# Builds the LVGL 9.5.0 static library that the lvgl task links against, once, outside the task tree.
# Source: an LVGL v9.5.0 checkout (commit 85aa60d18b). Config: lv_conf.prebuilt.h next to this script.
set -euo pipefail
SRC="${1:?usage: build-lvgl.sh <lvgl-9.5.0-source-dir>}"
P="${LVGL_PREFIX:-$HOME/.cache/v7b-lvgl}"
HERE="$(dirname "$(readlink -f "$0")")"
mkdir -p "$P/lvgl" "$P/conf"
cp -r "$SRC/src" "$SRC/lvgl.h" "$SRC/lv_version.h" "$SRC/lvgl_private.h" "$P/lvgl/"
cp "$HERE/lv_conf.prebuilt.h" "$P/conf/lv_conf.h"
cat > "$P/CMakeLists.txt" <<'CM'
cmake_minimum_required(VERSION 3.21)
project(lvgl_prebuilt C)
file(GLOB_RECURSE SRC lvgl/src/*.c)
add_library(lvgl STATIC ${SRC})
target_compile_definitions(lvgl PUBLIC LV_CONF_INCLUDE_SIMPLE)
target_include_directories(lvgl PUBLIC lvgl conf)
CM
cmake -S "$P" -B "$P/build" -G Ninja -DCMAKE_BUILD_TYPE=Release >/dev/null
cmake --build "$P/build"
