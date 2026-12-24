# drumKitDemo

A virtual drum kit in one HTML file. You play it with the keyboard, mouse or touch, and you can record and replay a take. The browser makes all sounds with the Web Audio API, so there are no sound files.

![Virtual Drum Kit during looped playback: round drum and cymbal pads with their keys on the left; record controls, volume and recent hits on the right](resultingPage.png)

[`PROMPT.md`](PROMPT.md) holds the prompt for this page.

## Usage

You need a current web browser. There is no build step. Open [`index.html`](index.html) in the browser, then click a pad or press its key.

| Key | Sound | Key | Sound |
| --- | --- | --- | --- |
| Q | Crash | F | Floor tom |
| W | Ride | G | Snare |
| E | Open hi-hat | Space | Kick |
| R | Splash | H | Clap |
| A | Hi-hat | J | Cowbell |
| S | Tom 1 | | |
| D | Tom 2 | | |

- **Record** starts a new take, and **Stop** ends it.
- **Play** replays the take. Select **Loop playback** to repeat it.
- **Clear** deletes the take.
- The **Volume** slider sets the output level.

Recording and playback stop when you hide the page.

## Known limits

- The first and last lines of `index.html` are Markdown code fences (three backticks). They are not part of the HTML. Delete them to get a clean HTML file.
- The take stays in memory only. A page reload or a new recording removes it.
- In the screenshot, the Splash pad is outside the visible stage at the right edge.
