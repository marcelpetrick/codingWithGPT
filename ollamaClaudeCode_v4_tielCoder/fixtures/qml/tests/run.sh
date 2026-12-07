#!/usr/bin/env bash
# Runs the QML tests headless with the Qt 6 test runner. Exit 0 = all passed.
# (/usr/bin/qmltestrunner on this machine is the Qt 5 one; it cannot load Qt 6 QML.)
cd "$(dirname "$0")/.." || exit 2
QT_QPA_PLATFORM=offscreen exec /usr/lib/qt6/bin/qmltestrunner -import qml -input tests "$@"
