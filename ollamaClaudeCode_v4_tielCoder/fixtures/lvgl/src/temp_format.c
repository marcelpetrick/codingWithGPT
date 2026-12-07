#include "temp_format.h"
#include <stdio.h>
#include <stdlib.h>

int temp_format(int c10, char *buf, size_t len)
{
    if (buf == NULL) return -1;
    return snprintf(buf, len, "%d.%d \xC2\xB0" "C", c10 / 10, abs(c10 % 10));
}
