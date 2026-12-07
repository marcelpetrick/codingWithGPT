cmake_minimum_required(VERSION 3.21)
project(thermostat C)
set(CMAKE_C_STANDARD 11)
# LVGL 9.5.0, prebuilt once outside this tree with a fixed headless lv_conf.h.
set(LVGL_PREFIX "$ENV{HOME}/.cache/v7b-lvgl" CACHE PATH "prebuilt LVGL")
add_library(lvgl STATIC IMPORTED)
set_target_properties(lvgl PROPERTIES
  IMPORTED_LOCATION "${LVGL_PREFIX}/build/liblvgl.a"
  INTERFACE_INCLUDE_DIRECTORIES "${LVGL_PREFIX}/lvgl;${LVGL_PREFIX}/conf"
  INTERFACE_COMPILE_DEFINITIONS LV_CONF_INCLUDE_SIMPLE)
add_library(thermostat STATIC src/temp_format.h src/temp_format.c src/thermostat.h src/thermostat.c)
target_include_directories(thermostat PUBLIC src)
target_link_libraries(thermostat PUBLIC lvgl m)
enable_testing()
add_subdirectory(tests)
