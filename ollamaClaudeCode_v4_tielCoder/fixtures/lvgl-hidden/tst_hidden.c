/* Hidden checks of the LVGL task. Run one check per process: tst_hidden <name>; tst_hidden --list. */
#include "../tests/testlib.h"
#include "temp_format.h"
#include "thermostat.h"
#define DEG " \xC2\xB0" "C"

static void fmt_negative_tenth(void) { char b[32]; temp_format(-5, b, sizeof b); CHECK_STR(b, "-0.5" DEG); }
static void fmt_negative_whole(void) { char b[32]; CHECK(temp_format(-120, b, sizeof b) == 9); CHECK_STR(b, "-12.0" DEG); }
static void fmt_zero(void) { char b[32]; temp_format(0, b, sizeof b); CHECK_STR(b, "0.0" DEG); }
static void fmt_small_buffer(void)
{
    char b[8]; memset(b, 'x', sizeof b);
    CHECK(temp_format(215, b, sizeof b) == -1);  /* needs 8 chars + zero */
    CHECK(b[0] == '\0');
    char exact[9];
    CHECK(temp_format(215, exact, sizeof exact) == 8);
}
static void fmt_null(void) { CHECK(temp_format(215, NULL, 16) == -1); }
static void create_bad_range(void)
{
    lv_obj_t *s = tl_screen();
    CHECK(thermostat_create(s, 300, 300) == NULL);
    CHECK(thermostat_create(s, 301, 300) == NULL);
}
static void initial_setpoint_clamped(void)
{
    lv_obj_t *s = tl_screen();
    thermostat_t *t = thermostat_create(s, 250, 300);
    CHECK(t && thermostat_get_setpoint(t) == 250);
    CHECK_STR(tl_text(s, "setpoint_label"), "25.0" DEG);
    thermostat_delete(t);
}
static void set_setpoint_clamps(void)
{
    lv_obj_t *s = tl_screen();
    thermostat_t *t = thermostat_create(s, 50, 300);
    CHECK(thermostat_set_setpoint(t, 999) == 300);
    CHECK(thermostat_get_setpoint(t) == 300);
    CHECK(lv_slider_get_value(tl_find(s, "setpoint")) == 300);
    CHECK(thermostat_set_setpoint(t, -40) == 50);
    CHECK_STR(tl_text(s, "setpoint_label"), "5.0" DEG);
    thermostat_delete(t);
}
static void mode_unknown_current(void)
{
    lv_obj_t *s = tl_screen();
    thermostat_t *t = thermostat_create(s, 50, 300);
    CHECK_STR(tl_text(s, "mode"), "--");
    CHECK_STR(tl_text(s, "current_label"), "--");
    thermostat_delete(t);
}
static void mode_boundaries(void)
{
    lv_obj_t *s = tl_screen();
    thermostat_t *t = thermostat_create(s, 50, 300);
    thermostat_set_current(t, 200);
    thermostat_set_setpoint(t, 205); CHECK_STR(tl_text(s, "mode"), "IDLE");
    thermostat_set_setpoint(t, 206); CHECK_STR(tl_text(s, "mode"), "HEAT");
    thermostat_set_setpoint(t, 195); CHECK_STR(tl_text(s, "mode"), "IDLE");
    thermostat_delete(t);
}
static void mode_cool_and_current_change(void)
{
    lv_obj_t *s = tl_screen();
    thermostat_t *t = thermostat_create(s, 50, 300);
    thermostat_set_current(t, 230);
    CHECK_STR(tl_text(s, "mode"), "COOL");
    thermostat_set_current(t, 199);
    CHECK_STR(tl_text(s, "mode"), "IDLE");
    CHECK_STR(tl_text(s, "current_label"), "19.9" DEG);
    thermostat_delete(t);
}
static void power_off_labels(void)
{
    lv_obj_t *s = tl_screen();
    thermostat_t *t = thermostat_create(s, 50, 300);
    thermostat_set_current(t, 180);
    tl_toggle(tl_find(s, "power"));
    CHECK(!thermostat_is_on(t));
    CHECK(lv_obj_has_state(tl_find(s, "setpoint"), LV_STATE_DISABLED));
    CHECK_STR(tl_text(s, "setpoint_label"), "OFF");
    CHECK_STR(tl_text(s, "mode"), "OFF");
    CHECK_STR(tl_text(s, "current_label"), "18.0" DEG);
    thermostat_delete(t);
}
static void power_on_restores(void)
{
    lv_obj_t *s = tl_screen();
    thermostat_t *t = thermostat_create(s, 50, 300);
    thermostat_set_current(t, 200);
    lv_obj_t *sw = tl_find(s, "power");
    tl_toggle(sw);
    CHECK(thermostat_set_setpoint(t, 240) == 240);   /* allowed while off */
    CHECK_STR(tl_text(s, "setpoint_label"), "OFF");
    tl_toggle(sw);
    CHECK(thermostat_is_on(t));
    CHECK(!lv_obj_has_state(tl_find(s, "setpoint"), LV_STATE_DISABLED));
    CHECK_STR(tl_text(s, "setpoint_label"), "24.0" DEG);
    CHECK_STR(tl_text(s, "mode"), "HEAT");
    thermostat_delete(t);
}
static void slider_event_updates_mode(void)
{
    lv_obj_t *s = tl_screen();
    thermostat_t *t = thermostat_create(s, 50, 300);
    thermostat_set_current(t, 250);
    tl_drag(tl_find(s, "setpoint"), 100);
    CHECK(thermostat_get_setpoint(t) == 100);
    CHECK_STR(tl_text(s, "mode"), "COOL");
    CHECK_STR(tl_text(s, "setpoint_label"), "10.0" DEG);
    thermostat_delete(t);
}

static const struct { const char *name; void (*fn)(void); } TESTS[] = {
    {"fmt_negative_tenth", fmt_negative_tenth}, {"fmt_negative_whole", fmt_negative_whole},
    {"fmt_zero", fmt_zero}, {"fmt_small_buffer", fmt_small_buffer}, {"fmt_null", fmt_null},
    {"create_bad_range", create_bad_range}, {"initial_setpoint_clamped", initial_setpoint_clamped},
    {"set_setpoint_clamps", set_setpoint_clamps}, {"mode_unknown_current", mode_unknown_current},
    {"mode_boundaries", mode_boundaries}, {"mode_cool_and_current_change", mode_cool_and_current_change},
    {"power_off_labels", power_off_labels}, {"power_on_restores", power_on_restores},
    {"slider_event_updates_mode", slider_event_updates_mode},
};

int main(int argc, char **argv)
{
    size_t n = sizeof TESTS / sizeof TESTS[0];
    if (argc == 2 && strcmp(argv[1], "--list") == 0) { for (size_t i = 0; i < n; i++) puts(TESTS[i].name); return 0; }
    for (size_t i = 0; argc == 2 && i < n; i++)
        if (strcmp(argv[1], TESTS[i].name) == 0) { TESTS[i].fn(); printf("%s %s\n", tl_failures ? "FAIL" : "PASS", argv[1]); return tl_failures ? 1 : 0; }
    fprintf(stderr, "usage: tst_hidden --list | <name>\n");
    return 2;
}
