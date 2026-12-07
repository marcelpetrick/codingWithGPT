#include "testlib.h"
#include "temp_format.h"
#include "thermostat.h"

int main(void)
{
    char buf[32];
    CHECK(temp_format(215, buf, sizeof buf) == (int)strlen("21.5 \xC2\xB0" "C"));
    CHECK_STR(buf, "21.5 \xC2\xB0" "C");
    temp_format(-5, buf, sizeof buf);
    CHECK_STR(buf, "-0.5 \xC2\xB0" "C");

    lv_obj_t *scr = tl_screen();
    thermostat_t *t = thermostat_create(scr, 50, 300);
    CHECK(t != NULL);
    CHECK_STR(tl_text(scr, "setpoint_label"), "20.0 \xC2\xB0" "C");
    tl_drag(tl_find(scr, "setpoint"), 225);
    CHECK(thermostat_get_setpoint(t) == 225);
    CHECK_STR(tl_text(scr, "setpoint_label"), "22.5 \xC2\xB0" "C");
    thermostat_set_current(t, 190);
    CHECK_STR(tl_text(scr, "mode"), "HEAT");

    tl_toggle(tl_find(scr, "power"));
    CHECK(!thermostat_is_on(t));
    CHECK(lv_obj_has_state(tl_find(scr, "setpoint"), LV_STATE_DISABLED));
    thermostat_delete(t);

    printf("%s: %d failure(s)\n", tl_failures ? "FAILED" : "PASSED", tl_failures);
    return tl_failures ? 1 : 0;
}
