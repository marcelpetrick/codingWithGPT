# GPX Distance Analyzer

A command-line script that computes the length of a GPX track. It adds the geodesic (WGS-84) distances between the track points.

## Usage

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python analyzeGPX.py COURSE_371589292.gpx
```

`COURSE_371589292.gpx` is a local file that git ignores. Use the path of your own `.gpx` file.

The script prints one line, `Total distance: <km> km`, with two decimals.

<img src="result.png" alt="Terminal that runs analyzeGPX.py on a course file and prints: Total distance: 5.42 km" width="800">

## Known limits

- The script reads only track points (`trk`, `trkseg`, `trkpt`). It ignores routes and waypoints.
- The distance is 2-D. Elevation does not count.
- The script also counts the gap between two segments or two tracks as distance.

## License

GPLv3 (c) 2025 [mail@marcelpetrick.it](mailto:mail@marcelpetrick.it)
