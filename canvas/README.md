# Drawing Canvas

A single HTML page for freehand drawing in the browser. It can send the drawing as a PNG to a web backend.

## Usage

Open `canvas.htm` in a browser. The page needs no build step and no libraries.

1. Hold the mouse button and drag to draw on the 800 x 600 canvas.
2. Select **Red**, **Black** or **White** to set the pen color. White paints white pixels over a line.
3. Select **Save** to send the drawing to a backend.

**Save** sends a `POST` request to `/save-drawing/` with this JSON body:

| Field | Content |
| --- | --- |
| `image_data` | The canvas as a PNG data URL |

The code comments name a Django app as the intended backend. To use a different endpoint, edit the `fetch` call in `saveDrawing()`.

## Known limits

- This directory has no backend. **Save** works only if you serve the page with your own endpoint.
- The code does not catch network errors. If the request cannot be sent, no message appears.
- The request has no CSRF token. The header line is only a comment.
- The page handles mouse events only, not touch events.
- The line width is fixed at 2 pixels. The page has no undo or clear button.
