# GitHub yearly contribution GIF

This script takes a screenshot of the GitHub contribution graph for each year from 2015 to 2023.
It then combines the screenshots into one looped GIF, so you can see all years in sequence.

![Animated GitHub contribution graphs of the profile marcelpetrick, one frame per year from 2023 back to 2015](looped_gif.gif)

## Usage

Requirements:

- Windows with Microsoft Edge.
- `msedgedriver.exe` that matches your Edge version, in the current directory.
- `pip install pillow selenium`. There is no `requirements.txt`.

Run the script from this directory:

```sh
python githubYearlyOutputScraper.py
```

The results are `output/commit_graph<year>.png` and `looped_gif.gif`. A run overwrites them.

To change the settings, edit `githubYearlyOutputScraper.py`:

| Setting | Place |
| --- | --- |
| `username`, `start_year`, `end_year` | `urlCreator()` |
| Frame time (500 ms) | `imageCombiner()` |

## Known limits

- The script uses the deprecated `executable_path` and `options.headless`. A current Selenium version can reject them.
- The script finds the graph with the CSS selector `div.js-yearly-contributions`. A GitHub layout change breaks it.
- It waits a fixed 2 seconds for each page.
- The `output/` path is relative and the directory must exist.
- The GIF includes every PNG in `output/`, sorted by name from last to first.

## How it was made

The idea was on my list: screenshot the contribution graph for each active year, then make a GIF.
I used a chat assistant and asked for ways to render the images. One suggestion was Selenium, which was new to me.
The Firefox driver did not work on this machine, so I asked for Edge code.
More prompts and some corrections gave the working script.

Time invested: 110 min. Without help it was definitely not below 4 h.
The code structure would have been better, but I did not want to change the generated code much.

## Recorded run

```
C:\Users\mpetrick\AppData\Local\Microsoft\WindowsApps\python3.11.exe C:\mpetrick\repos\codingWithGPT\githubYearlyOutputScraper\githubYearlyOutputScraper.py 
C:\mpetrick\repos\codingWithGPT\githubYearlyOutputScraper\githubYearlyOutputScraper.py:51: DeprecationWarning: headless property is deprecated, instead use add_argument('--headless') or add_argument('--headless=new')
  options.headless = True
C:\mpetrick\repos\codingWithGPT\githubYearlyOutputScraper\githubYearlyOutputScraper.py:54: DeprecationWarning: executable_path has been deprecated, please pass in a Service object
  browser = webdriver.Edge(executable_path=edge_driver_path, options=options)
{2015: 'https://github.com/marcelpetrick?tab=overview&from=2015-01-01&to=2015-12-31', 2016: 'https://github.com/marcelpetrick?tab=overview&from=2016-01-01&to=2016-12-31', 2017: 'https://github.com/marcelpetrick?tab=overview&from=2017-01-01&to=2017-12-31', 2018: 'https://github.com/marcelpetrick?tab=overview&from=2018-01-01&to=2018-12-31', 2019: 'https://github.com/marcelpetrick?tab=overview&from=2019-01-01&to=2019-12-31', 2020: 'https://github.com/marcelpetrick?tab=overview&from=2020-01-01&to=2020-12-31', 2021: 'https://github.com/marcelpetrick?tab=overview&from=2021-01-01&to=2021-12-31', 2022: 'https://github.com/marcelpetrick?tab=overview&from=2022-01-01&to=2022-12-31', 2023: 'https://github.com/marcelpetrick?tab=overview&from=2023-01-01&to=2023-12-31'}
processing 2015
processing 2016
processing 2017
processing 2018
processing 2019
processing 2020
processing 2021
processing 2022
processing 2023

Process finished with exit code 0
```
