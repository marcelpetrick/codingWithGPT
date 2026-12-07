#pragma once
#include <stdbool.h>
#include "lvgl.h"

/* Thermostat screen for LVGL 9. Temperatures are integers in tenths of a
 * degree Celsius (215 = 21.5 °C) and are shown with temp_format().
 *
 * thermostat_create() builds these children on parent, each with a name
 * set by lv_obj_set_name():
 *   "setpoint"        lv_slider, range min_c10..max_c10; the set point starts at
 *                     200, clamped into the range
 *   "setpoint_label"  lv_label: the set point, or "OFF" while the power is off
 *   "current_label"   lv_label: the current temperature; "--" until one is set
 *   "power"           lv_switch, starts checked (on)
 *   "mode"            lv_label: "HEAT" if set point > current + 5,
 *                     "COOL" if set point < current - 5, else "IDLE";
 *                     "--" until a current temperature is set; "OFF" while the power is off
 * Returns NULL if min_c10 >= max_c10.
 *
 * A user change of the slider (LV_EVENT_VALUE_CHANGED) sets the set point and
 * updates the labels. A user change of the switch (LV_EVENT_VALUE_CHANGED) turns
 * the thermostat on or off: off disables the slider (LV_STATE_DISABLED), on
 * enables it again and shows the values again. */
typedef struct thermostat thermostat_t;

thermostat_t *thermostat_create(lv_obj_t *parent, int min_c10, int max_c10);

/* Clamps v into the range, moves the slider, updates the labels, and returns
 * the clamped value. Works also while the power is off. */
int thermostat_set_setpoint(thermostat_t *t, int v);
int thermostat_get_setpoint(const thermostat_t *t);

/* Sets the measured temperature and updates current_label and mode. */
void thermostat_set_current(thermostat_t *t, int c10);

bool thermostat_is_on(const thermostat_t *t);

/* Deletes the children and frees t. NULL is allowed. */
void thermostat_delete(thermostat_t *t);
