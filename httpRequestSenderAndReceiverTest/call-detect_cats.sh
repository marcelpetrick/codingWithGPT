#!/bin/bash

# run from the script directory, so that the relative paths work
cd "$(dirname "$0")" || exit 2

# call the python script and pass the parameters (folder, frame limit)
python3 sender_catProcessor.py tempgifs 1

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
    echo "Detection failed." >&2
    exit "$is_cat_detected"
fi


# example: directly manipulated
# $ ./call-detect_cats.sh
# Return Value: 0
# Cat is detected.
