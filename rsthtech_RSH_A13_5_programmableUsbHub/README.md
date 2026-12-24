# Programmable USB hub (RSHTECH RSH-A13-5)

Switch the power of single USB hub ports from Linux with `uhubctl`. The Python script `ledPlayer.py` is meant to blink a USB LED on one port in time with a melody.

## Installation (Manjaro Linux)

Install `uhubctl` with yay (an AUR helper):

```bash
yay -S uhubctl
```

For the script, install the Python packages in a virtual environment:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

## Switch a port

Replace `<hub-location>` with the location of the hub (for example `2-1`).

```bash
sudo uhubctl -l <hub-location> -p 1 -a 0  # turn port 1 off
sudo uhubctl -l <hub-location> -p 1 -a 1  # turn port 1 on
```

## LED melody player

```bash
python3 ledPlayer.py
```

For each note, the script turns the port on, plays a sine tone, and turns the port off. It calls `sudo uhubctl` for both switches and stops if a call fails.

Edit these constants in [ledPlayer.py](ledPlayer.py):

| Constant | Value | Meaning |
| --- | --- | --- |
| `HUB_LOCATION` | `"2-1"` | Hub location for `uhubctl` |
| `PORT_NUMBER` | `1` | Port to switch |
| `NOTES_FILE` | `odeToJoy.notes` next to the script | Notes, separated by white space |
| `TEMPO` | `120` | Beats per minute |

The notes are `C D E F G A B`. [odeToJoy.notes](odeToJoy.notes) holds "Ode to Joy".

## Hardware notes

[5411.md](5411.md) is a USB descriptor dump of Realtek RTS5411 hubs (ID `0bda:5411`). Each reports 4 ports with per-port power switching.

## Known limits

- All notes have the same length. Extra spaces in the notes file do not make rests.
