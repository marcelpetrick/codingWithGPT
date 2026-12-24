import os
import sys

from PIL import Image, ImageDraw
import numpy as np
from mazelib import Maze
from mazelib.solve.BacktrackingSolver import BacktrackingSolver


def image_to_grid(img_path):
    """Convert a maze image to a 2D grid: 1 is a wall, 0 is open."""
    img = Image.open(img_path).convert('RGB')
    width, height = img.size
    # White is open. The red goal letter is open too, because it covers the centre.
    grid = [[1 for _ in range(height)] for _ in range(width)]
    for x in range(width):
        for y in range(height):
            red, green, _ = img.getpixel((x, y))
            if red == 255 or red > green:
                grid[x][y] = 0
    return grid


def is_reachable(grid, start, end):
    """Check for a path between two cells. The mazelib solver never stops without one."""
    todo, seen = [start], {start}
    while todo:
        x, y = todo.pop()
        if (x, y) == end:
            return True
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            cell = (x + 2 * dx, y + 2 * dy)
            if (cell not in seen and 0 < cell[0] < len(grid) and 0 < cell[1] < len(grid[0])
                    and not grid[x + dx][y + dy] and not grid[cell[0]][cell[1]]):
                seen.add(cell)
                todo.append(cell)
    return False


def solve_with_mazelib(grid):
    """Solve the maze using mazelib. Return the path, or None if there is none."""
    # The goal is the cell at the image centre. Cells have odd coordinates.
    end = ((len(grid) // 2) | 1, (len(grid[0]) // 2) | 1)
    if not is_reachable(grid, (1, 1), end):
        return None
    m = Maze()
    m.grid = np.array(grid)
    m.start = (1, 0)
    m.end = end
    m.solver = BacktrackingSolver()
    m.solve()
    # mazelib leaves the entrance and the goal out of the path
    path = m.solutions[0]
    if path[-1:] != [end]:
        path = path + [end]
    return [m.start] + path


def draw_solution_on_image(img_path, solution):
    """Draw the solution path on the maze image."""
    img = Image.open(img_path).convert('RGB')
    draw = ImageDraw.Draw(img)
    draw.line([(int(x), int(y)) for x, y in solution], fill="blue", width=1)
    img.save("labyrinth_solved_with_mazelib.png")
    img.show()


def main():
    if not os.path.isfile("labyrinth.png"):
        print("labyrinth.png not found. Run labyrinthMaker.py first.", file=sys.stderr)
        return 2

    # Convert the maze image to a 2D grid
    grid = image_to_grid("labyrinth.png")

    # Solve the maze using mazelib
    solution = solve_with_mazelib(grid)
    if solution is None:
        print("No path to the goal. Generate a new labyrinth.", file=sys.stderr)
        return 1

    # Draw the solution on the image
    draw_solution_on_image("labyrinth.png", solution)
    print("Solution saved to labyrinth_solved_with_mazelib.png")
    return 0


if __name__ == '__main__':
    sys.exit(main())
