# labyrinthMaker

Two Python scripts for mazes. `labyrinthMaker.py` draws a random maze as a PNG image. `labyrinthSolver.py` tries to solve that image with `mazelib`.

<img src="labyrinth.png" width="210" alt="Small black-and-white pixel maze with a red letter A in the middle">

## Usage

Use Python 3.12 or 3.13. NumPy 2.5.5 requires 3.12 or later, and `mazelib` 0.9.16 declares versions below 3.14.

```bash
pip install -r requirements.txt
python labyrinthMaker.py 10 10
python labyrinthSolver.py
```

- `labyrinthMaker.py WIDTH HEIGHT` sets the size in maze cells. The image is `2*WIDTH+1` by `2*HEIGHT+1` pixels.
- The generator writes `labyrinth.png` in the current directory.
- The solver has no arguments. It reads `labyrinth.png`, writes `labyrinth_solved_with_mazelib.png` and opens the image.
- The solver starts at pixel (1, 0) and ends at the cell at the image centre. It exits with `1` if there is no path.

## Known limits

- The generator overwrites the `labyrinth.png` in this repository.
- The committed `labyrinth_solved.png` shows no solution path. It is an old result, and the solver does not write that file.
- The generator leaves some cells sealed off. If the goal is one of them, the solver reports that there is no path.
- The solver treats the red letter as open floor. The path can cross walls that the letter covers.
- The solver walks at random. Large mazes (about 60 by 60 cells) can take very long.
- `wall_thickness = 3` does not set a wall width. It sets the spacing of extra open points in the grid.
