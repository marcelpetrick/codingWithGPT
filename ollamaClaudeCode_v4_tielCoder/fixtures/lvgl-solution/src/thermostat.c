#include "thermostat.h"
#include "temp_format.h"
#include <stdlib.h>

struct thermostat {
    lv_obj_t *slider, *setpoint_label, *current_label, *power, *mode;
    int min, max, setpoint, current;
    bool has_current, on;
};

static int clamp(const thermostat_t *t, int v) { return v < t->min ? t->min : v > t->max ? t->max : v; }

static void refresh(thermostat_t *t)
{
    char buf[32];
    if (t->has_current) { temp_format(t->current, buf, sizeof buf); lv_label_set_text(t->current_label, buf); }
    else lv_label_set_text(t->current_label, "--");
    if (!t->on) {
        lv_label_set_text(t->setpoint_label, "OFF");
        lv_label_set_text(t->mode, "OFF");
        lv_obj_add_state(t->slider, LV_STATE_DISABLED);
        return;
    }
    lv_obj_remove_state(t->slider, LV_STATE_DISABLED);
    temp_format(t->setpoint, buf, sizeof buf);
    lv_label_set_text(t->setpoint_label, buf);
    if (!t->has_current) lv_label_set_text(t->mode, "--");
    else if (t->setpoint > t->current + 5) lv_label_set_text(t->mode, "HEAT");
    else if (t->setpoint < t->current - 5) lv_label_set_text(t->mode, "COOL");
    else lv_label_set_text(t->mode, "IDLE");
}

static void on_slider(lv_event_t *e)
{
    thermostat_t *t = lv_event_get_user_data(e);
    t->setpoint = clamp(t, lv_slider_get_value(t->slider));
    refresh(t);
}

static void on_power(lv_event_t *e)
{
    thermostat_t *t = lv_event_get_user_data(e);
    t->on = lv_obj_has_state(t->power, LV_STATE_CHECKED);
    refresh(t);
}

static lv_obj_t *named(lv_obj_t *o, const char *name) { lv_obj_set_name(o, name); return o; }

thermostat_t *thermostat_create(lv_obj_t *parent, int min_c10, int max_c10)
{
    if (min_c10 >= max_c10) return NULL;
    thermostat_t *t = calloc(1, sizeof *t);
    if (!t) return NULL;
    t->min = min_c10; t->max = max_c10; t->on = true;
    t->setpoint = clamp(t, 200);
    t->slider = named(lv_slider_create(parent), "setpoint");
    lv_slider_set_range(t->slider, min_c10, max_c10);
    lv_slider_set_value(t->slider, t->setpoint, LV_ANIM_OFF);
    t->setpoint_label = named(lv_label_create(parent), "setpoint_label");
    t->current_label = named(lv_label_create(parent), "current_label");
    t->power = named(lv_switch_create(parent), "power");
    lv_obj_add_state(t->power, LV_STATE_CHECKED);
    t->mode = named(lv_label_create(parent), "mode");
    lv_obj_add_event_cb(t->slider, on_slider, LV_EVENT_VALUE_CHANGED, t);
    lv_obj_add_event_cb(t->power, on_power, LV_EVENT_VALUE_CHANGED, t);
    refresh(t);
    return t;
}

int thermostat_set_setpoint(thermostat_t *t, int v)
{
    t->setpoint = clamp(t, v);
    lv_slider_set_value(t->slider, t->setpoint, LV_ANIM_OFF);
    refresh(t);
    return t->setpoint;
}

int thermostat_get_setpoint(const thermostat_t *t) { return t->setpoint; }

void thermostat_set_current(thermostat_t *t, int c10)
{
    t->current = c10; t->has_current = true;
    refresh(t);
}

bool thermostat_is_on(const thermostat_t *t) { return t->on; }

void thermostat_delete(thermostat_t *t)
{
    if (!t) return;
    lv_obj_delete(t->slider); lv_obj_delete(t->setpoint_label); lv_obj_delete(t->current_label);
    lv_obj_delete(t->power); lv_obj_delete(t->mode);
    free(t);
}
