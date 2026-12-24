# qml_UIgeneration

A test of AI code generation for user interfaces. A text description of a window with a sidebar becomes QML (Qt) code.

The description, from the comment in [test.qml](test.qml): a sidebar on the left has the buttons "first", "second" and "third". A click on a button shows the related view, with the number 1, 2 or 3, to the right of the sidebar.

## Run

1. Open https://qmlonline.kde.org/.
2. Paste the content of `test.qml` into the editor.
3. Run the code.

The file imports `QtQuick 2.15` and `QtQuick.Controls 2.15`.

## What is in the window

- A window of 640 x 480 pixels with the title "Sidebar Example".
- A dark sidebar, 25% of the window width, with the three buttons.
- A `StackView` that replaces the current view on each click.

## Known limits

- The views show `1111`, `2222` and `3333`, not `1`, `2` and `3` as the description asks.
