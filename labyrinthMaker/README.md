# labyrinthMaker

Two Python scripts for mazes. `labyrinthMaker.py` draws a random maze as a PNG image. `labyrinthSolver.py` tries to solve that image with `mazelib`.

<img src="labyrinth.png" width="210" alt="Small black-and-white pixel maze with a red letter A in the middle">

## Usage

There is no requirements file. The generator needs Pillow. The solver also needs `numpy` and `mazelib`.

```bash
pip install "Pillow<10" numpy mazelib
python labyrinthMaker.py 10 10
python labyrinthSolver.py
```

- `labyrinthMaker.py WIDTH HEIGHT` sets the size in maze cells. The image is `2*WIDTH+1` by `2*HEIGHT+1` pixels.
- The generator writes `labyrinth.png` in the current directory.
- The solver has no arguments. It reads `labyrinth.png`, writes `labyrinth_solved_with_mazelib.png` and opens the image.
- The solver starts at pixel (1, 0) and ends at the image centre.

## Known limits

- The generator calls `font.getsize`, which Pillow 10 removed. Use an older Pillow.
- The generator overwrites the `labyrinth.png` in this repository.
- The committed `labyrinth_solved.png` shows no visible solution path. The current solver does not write a file with that name.
- `wall_thickness = 3` does not set a wall width. It sets the spacing of extra open points in the grid.
