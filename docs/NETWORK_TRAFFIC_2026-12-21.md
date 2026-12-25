# Network traffic report, 2026-12-21

## Verdict

- **The 144 GiB did not use your internet connection.** The btop panel shows the interface `lo` (127.0.0.1). This traffic stays inside the laptop.
- **The current source is the Trudering game.** Its Playwright browser tests load the full game from a local `vite preview` server again and again.
- **The total is not for today only.** The counter started at the last boot, 2026-12-18 09:37. It covers 3.5 days.
- **The real network traffic is small.** Wi-Fi moved 3.4 GiB down and 2.0 GiB up in the same 3.5 days.
- **No action is necessary.** Nothing in the measured data points to a runaway upload or download.

## Numbers

Source: `/proc/net/dev`, read on 2026-12-21 at 21:53.

| Interface | Meaning | Received | Sent |
|---|---|---:|---:|
| `lo` | Inside the laptop only | 145.0 GiB | 145.0 GiB |
| `wlp0s20f3` | Wi-Fi, the real network | 3.4 GiB | 2.0 GiB |
| `docker0` | Docker bridge, also local | 0.01 GiB | 0.75 GiB |

On `lo`, each byte counts as sent and as received. The two 145 GiB values are the same data, so do not add them.

## What makes the traffic now

The sampler read all loopback TCP sockets for 150 s (21:54 to 21:56) and compared them with the `lo` counter.

| Item | Value |
|---|---|
| Total on `lo` in 150 s | 148.0 MB |
| Sent by the Trudering server, port 51701 | At least 138 MB (93%) |
| Server process | PID 2287947, `vite preview --port 51701 --strictPort` |
| Started by | `npx playwright test` (PID 2287858) |
| Directory | `/home/mpetrick/repos/trudering-open-world` |
| Receiver | Headless Chrome, started by Playwright |

The 93% is a lower limit. It is the sum of the 30 largest connections, and all 30 belong to this server.

### Why the graph shows spikes

1. Playwright starts each test with an empty browser cache.
2. The test opens the game, and the browser loads all the world files again.
3. One full load is about 23 MB and takes less than 1 s. This makes one spike.
4. The next test does the same. In the sample, the large loads came 12 s to 47 s apart.

The largest files in `dist/` explain the size of a load:

| File | Size |
|---|---:|
| `world/turnerschule/buildings.glb` | 13.0 MB |
| `world/turnerschule/ground.webp` | 3.6 MB |
| `world/turnerschule/terrain.bin` | 2.4 MB |
| `world/turnerschule/roads.bin` | 1.4 MB |
| `assets/three-*.js` | 0.7 MB |

## What made the 145 GiB since boot

**The Trudering tests are the probable main source, but this part is not proven.** The kernel keeps no traffic history for each process, and no tool on this laptop recorded it.

- 145 GiB is equal to about 6,800 full game loads of 23 MB.
- The project has 107 `test(` calls in 38 end-to-end spec files. One full run can thus move some GB.
- The Claude Code logs for 2026-12-20 and 2026-12-21 show more than 150 commands with `npx playwright` in the main Trudering directory. Some of these commands do not run tests.
- Parallel Trudering worktrees also ran Playwright. Some of these runs use a sandbox, and their traffic is possibly not in the `lo` counter.

## Other processes that were checked

| Process | Result |
|---|---|
| RitterRadar container, port 8000 | Not the source. Its health check runs each 30 s, but the reply is only 15 bytes. |
| Codex, port 36435 | Not the source. Its open local connections moved less than 0.1 MB in total. |
| Java and Gradle build | Not the source. Its open local connections moved about 0.2 MB in total. |
| Claude Code and Codex to the internet | Real traffic, but small. The largest open connection had sent 14 MB. |

## How to see the real internet traffic

1. In btop, push `n` or `b` until the network panel shows `wlp0s20f3`.
2. Optional: install `vnstat` to get totals for each day.
3. Optional: install `nethogs` to see the traffic of each process. It does not show loopback traffic by default.

To see which local servers run now:

```bash
ss -tlnp
```

## Limits of this check

- The check ran without root. Sockets of other users have no process name in the data.
- The 150 s sample shows the state at that time only. It does not show the full 3.5 days.
- No process was stopped, and no setting was changed.
