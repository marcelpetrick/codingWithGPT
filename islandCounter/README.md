# Island counter

A Python script that counts the islands in a text map. It recreates a coding test from a job interview some years ago. The exact notation was forgotten, so this one is made up. Sites such as HackerRank or GeeksforGeeks have similar challenges.

## Map format

- `X` is land and `_` is water. All lines must have the same length.
- Land cells that touch horizontally, vertically or diagonally belong to the same island.
- The border of the map counts as water.

The four maps in [`dataset/`](dataset/README.md) are 20 by 20 and have 1, 2, 3 and 4 islands. The difficulty increases: the first islands are fully surrounded by water, later ones touch the border.

## Usage

You need Python 3 only. Run the unit tests:

```sh
python islandCounter.py
```

The tests read the `.txt` files in `dataset/` in name order and compare the island counts with 1, 2, 3 and 4. They also count one large island. To count your own map, call `count_islands(read_file_to_matrix(path))`.

## How it was made

A working solution with a unit test took less than an hour with the help of ChatGPT (GPT-4). The prompts are comments above the functions. The search algorithm and the order of the sub-tasks were already known. There were two small errors, caused by the different structure of the local file. The estimate for the same solution without help is at least 2 to 4 hours. The author's verdict was: "So the speedup is like 100%?"

## Recorded run

```
Testing started at 16:24 ...
Launching unittests with arguments python -m unittest islandCounter.TestCountIslands.test_count_islands in C:\mpetrick\repos\codingWithGPT\islandCounter


Ran 1 test in 0.007s

OK
checking now file: dataset\test0_1island.txt
checking now file: dataset\test1_2islands.txt
checking now file: dataset\test2_3islandsWithBorders.txt
checking now file: dataset\test3_4islandsWithBorders.txt

Process finished with exit code 0
```
