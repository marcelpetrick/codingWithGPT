#!/bin/bash

while true; do
    clear

    # Locate all Python processes (by process name) and fetch their PIDs
    python_pids=$(pgrep '^python[0-9.]*$')

    echo "Python processes and their file descriptors:"
    echo "---------------------------------------------"

    # Iterate over each PID and display the number of file descriptors and tasks
    for pid in $python_pids; do
        # Check if /proc/$pid exists to avoid potential errors
        if [ -d "/proc/$pid" ]; then
            fd_count=$(find "/proc/$pid/fd" -mindepth 1 | wc -l)
            task_count=$(find "/proc/$pid/task" -mindepth 1 -maxdepth 1 | wc -l)
            echo "PID: $pid - File Descriptors: $fd_count - Tasks: $task_count"
        fi
    done

    sleep 1
done
