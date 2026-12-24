# GeoLocViz

GeoLoc(ation)Viz(ualizer) reads a list of place names from a text file and plots them on a 2D map. It shows where your trips and destinations are, without a manual search for coordinates.

<img src="map.png" width="800" alt="Map of Germany and its neighbors with red triangles at the capitals of the German federal states">

The picture shows the output for `bundeslaender_germany.md`.

## Usage

Requirements: Python 3 and `geopy`, `matplotlib`, `basemap`.

```bash
pip install -r requirements.txt
python geoLocViz.py touristlocations_example.md
```

Each line of the input file has this form:

```text
* 20230408 Waldspielplatz Pöring, Germany
```

The script removes the first 10 characters of each line, so keep the `* YYYYMMDD ` prefix. It also removes text in parentheses, commas and slashes.

The result is `map.png` in the current directory. The map covers the area of your places plus a margin.

Coordinates come from the Photon geocoding service and need a network connection. The script stores them in `geocache.json` and reads them from there on the next run.

To run the unit tests:

```bash
python UT_geoLocViz.py
```

## Known limits

- Each run overwrites `map.png`. A run in this directory replaces the picture above.
- Without a file argument, the script plots nothing.
- The script skips a place that Photon does not find. Of the request errors, it handles only a timeout.
- The unit tests overwrite `geocache.json` in the current directory with test data. Make a copy before you run them.

## Author

Marcel Petrick - mail@marcelpetrick.it
