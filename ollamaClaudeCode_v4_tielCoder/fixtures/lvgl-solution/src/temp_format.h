#pragma once
#include <stddef.h>

/* Writes c10 (a temperature in tenths of a degree Celsius) into buf as
 * "<sign><degrees>.<tenth> °C", for example 215 -> "21.5 °C", -5 -> "-0.5 °C",
 * 0 -> "0.0 °C", -120 -> "-12.0 °C". The degree sign is UTF-8 (0xC2 0xB0).
 * Returns the length of the string. Returns -1 if buf is NULL or if len is too
 * small for the whole string and its terminating zero; buf then holds "" (if len > 0). */
int temp_format(int c10, char *buf, size_t len);
