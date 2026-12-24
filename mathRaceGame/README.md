# Math Race Game

A first draft of a math racing game for first graders, to practise addition and subtraction up to 20.
Each correct answer moves your car forward. The computer car moves at a fixed interval.

## Run

The game is one page, [index.html](index.html), with Python code that [Brython](https://brython.info/) runs in the browser.
The browser loads Brython 3.11.0 from a CDN, so you need an internet connection.

```bash
python3 -m http.server 1337
```

Run the command in this directory. Then open http://localhost:1337/

## Play

Set the options, click **Start Game**, wait for the countdown, then click the correct answer out of three.

| Setting | Default | Range |
| --- | --- | --- |
| Number of Questions | 10 | 5 to 100 |
| AI Speed (ms per step) | 3000 | 1000 to 10000 |
| Car Color | red | any |

A wrong answer does not move your car. At the end, the game shows the share of correct answers.

## Known limits

- Do not click **Start Game** again during the countdown. One countdown timer then stays active and restarts the game every second.
- The code does not check the ranges of typed values.
