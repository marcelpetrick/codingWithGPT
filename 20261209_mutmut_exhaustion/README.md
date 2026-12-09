# 2026-12-09: desktop session loss during mutation testing

Analysis of the journal on `precision5570` (Manjaro, kernel 7.3.4, KDE Plasma on Wayland,
20 CPU threads, 31 GiB RAM, NVIDIA RTX A2000 8 GB Laptop GPU).

## Verdict

- The machine did not crash. Only the Plasma desktop session ended, at 12:23:34. The laptop
  stayed up the whole time (up since 2026-12-08 20:27).
- I found no sign of a hardware fault or of the machine running out of memory.
- The session ended because the D-Bus message bus of the user session stopped. systemd then
  ended the session and SDDM showed the login screen.
- The journal does not say why the bus stopped. The strongest suspect is the AgentWhileTrue
  mutation run (`mutmut`). That run was stopped 38 seconds before the bus went down.
- The "CPU exhaustion" lines (SIGXCPU) are the normal timeout of `mutmut`. They are not a fault.
- The real load problem was the worker count: 5 parallel runs × 20 workers = up to 100 test
  processes on 20 CPU threads.

## Timeline

| Time | Event |
|---|---|
| 09:18–10:26 | Many Python test processes crashed with core dumps, from `mutmut` runs in scratchpads. |
| 12:16–12:19 | The NVIDIA driver logged 15 `NV_ERR_NO_MEMORY` errors (21 more at 09:xx). |
| 12:18–12:22 | 39 `mutmut` test processes were stopped with signal 24, SIGXCPU. |
| 12:22:56 | A Claude session in `AgentWhileTrue` ran `pkill -f "$S/mutvenv/bin/mutmut"` (a scratchpad path only). |
| **12:23:34.13** | **The user D-Bus bus (`dbus-broker`) stopped.** It stopped cleanly: no signal, no core dump. |
| 12:23:34.14 | systemd started "Exit the Session" and stopped all apps. Plasma logged "context kaput". |
| 12:23:35 | SDDM showed the login screen. |
| 14:18:33 | A login failed with a wrong password. The next login worked. |

## What was ruled out

- **Hardware or kernel:** no panic, no machine-check error, no GPU reset, no reboot.
- **Out of memory:** the kernel did not kill any process for lack of memory.
- **GPU errors:** the A2000 refused some memory requests. The same errors at 09:xx did not end
  the session, so they are a side effect of the load, not the cause.
- **A crash of KWin or Plasma:** neither left a core dump. KWin still ran after the bus stopped.
- **A normal logout:** a Plasma logout closes the apps first. Here the bus stopped first.
- **`tokenUsage2` mutation run (10:48):** its code only reads `/proc` and calls `notify-send`.

## Main suspect: the AgentWhileTrue mutation run (not proven)

1. Five parallel `mutmut` runs went over all of `src/agent_while_true/`. That code includes its
   own D-Bus client (`terminal/dbus.py`) and the Konsole `sendText` path.
2. `tests/conftest.py` removes `DBUS_SESSION_BUS_ADDRESS` only for tests without the `konsole`
   marker. Tests with that marker reach the real session bus. With mutated code, they can send
   unexpected messages to it.
3. That run was being stopped 38 seconds before the bus went down. It was the only unusual
   activity in that minute.
4. The `pkill` pattern was narrow. The `pkill` itself probably did not stop the bus.

`dbus-broker` logs nothing about why it stopped, so the link is not proven. To check it, run the
mutation run again without the `konsole` tests and with a private session bus. If the session
stays up, that confirms the suspect.

## What SIGXCPU means here

SIGXCPU is the built-in timeout of `mutmut`. It is not a sign that the machine ran out of CPU.

1. `mutmut` measures the test time on the unchanged code.
2. For each mutant it sets a CPU-time limit (`RLIMIT_CPU`) on the test process:
   `ceil((test_time + timeout_constant) × timeout_multiplier × 2)`. With the defaults (1.0 and
   15.0) that is about 30 times the normal test time.
3. Some mutants make the code loop forever. That process keeps using CPU.
4. When the process passes its limit, the kernel sends it SIGXCPU (signal 24). If it still runs
   one second later, it gets SIGKILL.
5. `mutmut` counts that mutant as "timeout". A timeout counts as caught in the score.

Source: `mutmut/__main__.py:1295` and `mutmut/stats.py:30` (mutmut in the scratchpad venv).
systemd-coredump logs each such stop as "terminated abnormally". This is noise, not a fault.

## Why the machine was overloaded

- `mutmut run` starts `os.cpu_count()` workers by default. On this laptop that is 20.
- Five runs (`mut-sim`, `mut-cli`, `mut-ui`, `mut-fsm`, `mut-io`) ran at the same time.
- Mutants with endless loops kept cores at 100% until their limits were reached.

## Five strategies to prevent it

### 1. Put all mutation work in one resource box (a systemd slice)

This gives "slow but as parallel as possible". A low `CPUWeight` lets the tests use every idle
core, but the desktop gets the CPU first when it needs it. `MemoryMax` is a hard limit, so the
kernel kills inside the slice and never touches Plasma. The user systemd already allows
`cpu memory pids` limits.

Create `~/.config/systemd/user/mutation.slice`:

```ini
[Slice]
CPUWeight=20
MemoryHigh=10G
MemoryMax=14G
TasksMax=600
```

Start every run inside it. All parallel runs then share one budget:

```sh
systemd-run --user --scope --slice=mutation.slice -- mutmut run --max-children 12
```

### 2. Limit the total number of workers

- Always pass `--max-children`.
- Keep the total for all runs at about 16 or fewer. That leaves 4 threads for the desktop.
- Run the module runs one after another with `--max-children 16`, not all at once with 20 each.
  The total time is about the same, and the memory use is about five times lower.

### 3. Make endless-loop mutants cheaper

- Set `timeout_multiplier = 5.0` in `[tool.mutmut]` (default 15). Endless loops then die about
  three times sooner, and they still count as caught.
- Set `mutate_only_covered_lines = true`.
- Use `do_not_mutate_patterns` for polling and sleep loops. That removes many endless-loop
  mutants before they run.

### 4. Keep tests away from the live desktop

This targets the session loss itself.

- Wrap each run in a private, throw-away session bus: `dbus-run-session -- mutmut run …`.
  A mutant can then only reach a dummy bus, never the Plasma bus.
- Leave out the live tests in mutation runs. Add `-m "not konsole"` to `pytest_add_cli_args`
  in the `[tool.mutmut]` section of AgentWhileTrue.

### 5. Run mutation tests away from the desktop session

- Run them in a container with CPU and memory limits and no session bus, for example
  `podman run --cpus 14 --memory 14g -v "$PWD:/w" … mutmut run`.
- Or run them on another machine or in CI.
- As a safety net on this laptop, use `systemd-oomd` (`ManagedOOMMemoryPressure=kill` on
  `mutation.slice`) or `earlyoom` set to prefer `mutmut`/`pytest`. The test processes then die
  first, never Plasma.

## Recommended default

Use strategies 1, 2 and 4 together:

```sh
systemd-run --user --scope --slice=mutation.slice -- \
  dbus-run-session -- mutmut run --max-children 16
```

- The slice keeps the desktop responsive and keeps any out-of-memory kill inside the box.
- The worker cap uses about 80% of the CPU threads whenever they are free.
- The private bus keeps mutants away from the session.

Add strategy 3 per project in `pyproject.toml`.

## Check commands

```sh
journalctl --list-boots --no-pager | tail -3
journalctl -b 0 --since "2026-12-09 12:23:30" --until "2026-12-09 12:23:36" -o short-precise --no-pager
journalctl -k -b 0 --no-pager | grep -c NV_ERR_NO_MEMORY
journalctl -b 0 --no-pager | grep -c "mutmut.*XCPU"
coredumpctl list --since "2026-12-09 09:00" --no-pager
```
