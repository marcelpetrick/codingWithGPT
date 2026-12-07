/* Minimal test support: a headless LVGL display and a check macro. */
#pragma once
#include <stdio.h>
#include <string.h>
#include "lvgl.h"

static int tl_failures;
#define CHECK(cond) do { if (!(cond)) { printf("FAIL %s:%d: %s\n", __FILE__, __LINE__, #cond); tl_failures++; } } while (0)
#define CHECK_STR(obj_text, want) do { const char *got_ = (obj_text); \
    if (strcmp(got_, (want)) != 0) { printf("FAIL %s:%d: got \"%s\", want \"%s\"\n", __FILE__, __LINE__, got_, (want)); tl_failures++; } } while (0)

static void tl_flush(lv_display_t *d, const lv_area_t *a, uint8_t *px) { (void)a; (void)px; lv_display_flush_ready(d); }

static lv_obj_t *tl_screen(void)
{
    static int ready;
    static uint8_t buf[320 * 40 * 2];
    if (!ready) {
        lv_init();
        lv_display_t *d = lv_display_create(320, 240);
        lv_display_set_buffers(d, buf, NULL, sizeof buf, LV_DISPLAY_RENDER_MODE_PARTIAL);
        lv_display_set_flush_cb(d, tl_flush);
        ready = 1;
    }
    lv_obj_t *scr = lv_obj_create(NULL);
    lv_screen_load(scr);
    return scr;
}

static lv_obj_t *tl_find(lv_obj_t *scr, const char *name)
{
    lv_obj_t *o = lv_obj_find_by_name(scr, name);
    if (!o) { printf("FAIL: no child named \"%s\"\n", name); tl_failures++; }
    return o;
}

static const char *tl_text(lv_obj_t *scr, const char *name)
{
    lv_obj_t *o = tl_find(scr, name);
    return o ? lv_label_get_text(o) : "<missing>";
}

/* What a user does: move the slider, or flip the switch. */
static void tl_drag(lv_obj_t *slider, int v)
{
    lv_slider_set_value(slider, v, LV_ANIM_OFF);
    lv_obj_send_event(slider, LV_EVENT_VALUE_CHANGED, NULL);
}

static void tl_toggle(lv_obj_t *sw)
{
    if (lv_obj_has_state(sw, LV_STATE_CHECKED)) lv_obj_remove_state(sw, LV_STATE_CHECKED);
    else lv_obj_add_state(sw, LV_STATE_CHECKED);
    lv_obj_send_event(sw, LV_EVENT_VALUE_CHANGED, NULL);
}
