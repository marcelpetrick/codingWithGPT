# Snake Game for Kids

A small, calm variant of Snake in Pygame for young children. The walls do not end the game, and the snake starts slowly.

<img src="snake_ingame.png" alt="Game window with a blue field, a short L-shaped snake in pink, yellow and green blocks, and three square fruits in blue, cyan and orange" width="600">

The screenshot shows a multicolour snake. The current code draws a pink snake. To get more colours, edit `rainbow_colors`.

## Run

Use Python 3 (written for 3.11) with Pygame.

```bash
cd snakeGameForKids
pip install -r requirements.txt
python snakeGameForKids.py
```

## Controls

| Key | Action |
|---|---|
| Arrow keys | Steer the snake |
| Space | Double the speed until the snake eats a fruit |
| Enter | Pause and resume |
| P / Q | Play again / quit, on the "You Lost!" screen |

The game ends only when the snake hits itself. At an edge, the snake comes back on the opposite side.

## Configuration

Edit these values in `snakeGameForKids.py`:

- `dis_width`, `dis_height`: window size (800 x 600).
- `snake_block`: size of one block (20).
- `snake_speed`: start speed (5 steps per second).
- `rainbow_colors`, `fruit_colors`: colours.

## Known limits

- The first fruit sets the speed to 10, not back to the start value of 5.
- "Play again" keeps the speed and the fruits of the last game.
- The window close button does not work during a pause or on the "You Lost!" screen.
- A fruit can appear on the snake.

## Future improvements

- poppy tunes and sound effects when something is eaten
- configurable wall-elements (left out to prevent confusion)

## Author

Marcel Petrick (mail@marcelpetrick.it)
