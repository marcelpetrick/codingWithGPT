# UDP Bowling Simulator

An interactive command-line tool that sends bowling scores as JSON over UDP. It tests the network and scoring path of a Qt6 bowling scoreboard application without the real hardware or backend.

## Run

Use Python 3.10 or newer. There are no external dependencies. The scoreboard application must listen on the target address.

```bash
cd udpBowlingSimulator
python3 main.py                   # sends to 127.0.0.1:7766
python3 main.py 127.0.0.1 7766    # host and port
```

## Commands

| Command | Action |
|---|---|
| `send <player> <turn> <first_score> <second_score> [third_score]` | Send one packet. `third_score` is 0 by default. |
| `file <path>` | Send the content of a JSON file unchanged. An invalid file gives a warning and is still sent. |
| `raw <json>` | Send a typed JSON object. An invalid object is not sent. |
| `demo-will` | Send three fixed packets for the player Will. |
| `demo-game [delay_seconds] [seed]` | Send a random 10-frame game for two players. The default delay is 0.35 s. |
| `help` | Show the commands. |
| `quit`, `exit`, Ctrl+C | Stop. |

## Packet format

```json
{"player":"Will","turn":0,"first_score":4,"second_score":5,"third_score":0}
```

All five keys are required. `player` is a non-empty string. `turn` is the frame index from 0 to 9.

## Example run

```
$ python3 main.py 127.0.0.1 7766
UDP sender -> 127.0.0.1:7766
Type 'help' for commands. Ctrl+C to quit.
what to send? > demo-game
[demo-game] Players: 1) Will  2) Risk
[demo-game] Delay: 0.35s per packet

[demo-game] Frame 01 | Will -> 4, 5, 0
-> sent 75 bytes: {"player":"Will","turn":0,"first_score":4,"second_score":5,"third_score":0}
[demo-game] Frame 01 | Risk -> 1, 5, 0
-> sent 75 bytes: {"player":"Risk","turn":0,"first_score":1,"second_score":5,"third_score":0}
...
[demo-game] Frame 10 | Risk -> 8, 2, 2
-> sent 75 bytes: {"player":"Risk","turn":9,"first_score":8,"second_score":2,"third_score":2}

[demo-game] Finished full game for both players.
what to send? > exit
bye.
```

## Known limits

- The scores are not range-checked.
- `demo-game` always uses the players Will and Risk. After a strike in frame 10, it can create an impossible pin count.
- The help text names `test/will_0.json`. This directory has no such file.
- A port that is not a number, a negative `demo-game` delay or Ctrl+D ends the program with a traceback.
