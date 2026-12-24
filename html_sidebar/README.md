# html_sidebar

A small page layout demo in plain HTML, CSS and JavaScript. A fixed sidebar switches between three content panes without a page reload.

## Usage

Open [`index.htm`](index.htm) in a web browser. There is nothing to install or build.

| Button | Action |
|---|---|
| Page 1, Page 2, Page 3 | Show that pane and hide the other two |
| Toggle Sidebar | Change the sidebar width between 100px and 50px |

| File | Content |
|---|---|
| [`index.htm`](index.htm) | Sidebar and the three panes |
| [`style.css`](style.css) | Layout and colors |
| [`script.js`](script.js) | `showContent` and `toggleSidebar` |

## Known limits

- `index.htm` links `styles.css`, but the file is `style.css`. The page therefore loads without its layout and colors. To correct this, change the link in `index.htm`.
- The toggle changes only the sidebar. The left margin of the content area stays at 100px in `style.css`.
