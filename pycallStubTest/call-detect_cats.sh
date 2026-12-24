#!/bin/bash

# call the python script next to this file and pass the parameters
python3 "$(dirname -- "$0")/detect_cats.py" foo/test 10

# store the return code (boolean value) in a variable
is_cat_detected=$?

# print the returned value
echo "Return Value: $is_cat_detected"

# store the returned value for later usage
# this is just an example, you might want to use it differently
if [ "$is_cat_detected" -eq 0 ]; then
    echo "Cat is detected."
elif [ "$is_cat_detected" -eq 1 ]; then
    echo "Cat is not detected."
else
    echo "Cat detection failed." >&2
    exit "$is_cat_detected"
fi


# example: directly manipulated
# $ ./call-detect_cats.sh
# Return Value: 0
# Cat is detected.
