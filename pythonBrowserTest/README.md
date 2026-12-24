# Pygame browser test

An experiment to run a Pygame program in a web browser. Verdict: `pygbag` did not work out, but Pyodide did.

## Change of plans

pygbag and pygame did not work well, because pygame can't draw. Pyodide works. `index.htm` loads Pyodide with `pygame-ce` and shows a red block that you move with the arrow keys.

## Run

Open `index.htm` in your browser. You need an internet connection and no build step.

- Deployment with GitHub Pages (noted as work in progress): [GitHub Pages](https://marcelpetrick.github.io/codingWithGPT/pythonBrowserTest/)
- Further development continues at [4-7-8-breathing-python-browser-prototype](https://github.com/marcelpetrick/4-7-8-breathing-python-browser-prototype).

## The pygbag attempt

`my_game/main.py` is a separate small Snake game. The snake follows the mouse, and the game ends after three fruits. To try the web build again:

```sh
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
pygbag my_game
```

`pygbag` writes the web files to `my_game/build/web`. You can serve them with `python3 -m http.server` from that directory.

## Known limits

- `index.htm` loads `pyodide.js` from a third-party demo site (`ryanking13.github.io`). The page stops working if that file goes away.
- `my_game/main.py` has a blocking main loop without `asyncio`.

## Author

mail@marcelpetrick.it
