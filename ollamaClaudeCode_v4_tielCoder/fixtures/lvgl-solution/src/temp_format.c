#include "temp_format.h"
#include <stdio.h>
#include <stdlib.h>

int temp_format(int c10, char *buf, size_t len)
{
    if (buf == NULL) return -1;
    int a = abs(c10);
    int n = snprintf(buf, len, "%s%d.%d \xC2\xB0" "C", c10 < 0 ? "-" : "", a / 10, a % 10);
    if (n < 0 || (size_t)n >= len) {
        if (len > 0) buf[0] = '\0';
        return -1;
    }
    return n;
}
