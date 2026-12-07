# Work record and requirements

Linux detects the light. Cleware's source gives the control reports.
The attached light reports the requested steady channel states after the user grants access.

## Plan

1. Identify the light and record its USB interface. Allow 5 minutes.
2. Verify the command bytes against Cleware's source. Allow 10 minutes.
3. Write tests and implement the Python commands. Allow 15 minutes.
4. Run checks from a clean clone and review the commits. Allow 20 minutes.
5. Cycle the light and test a pair of colors when access is available. Allow 5 minutes.

## Requirements

| ID | Outcome | Decision and implementation | Acceptance check |
| --- | --- | --- | --- |
| USB-01 | Identify the hardware and describe what it can do. | Compare the USB descriptors with Cleware's Linux source and the controller data sheet. Record observed and inferred details in [README.md](../README.md). | Match the IDs and report sizes against the attached light. Check the controller claim against both sources. |
| USB-02 | Change the light from Python. | Use the Python standard library and Linux hidraw to avoid a third-party runtime dependency. Implement steady colors, a color cycle, all off, and a software blink at 0.5, 1 and 2 seconds. | Check the reports for each operation with a fixture. Confirm changes with the attached light when the account can open its control port. |
| USB-05 | Show the state of local agents. | Use the profile status interfaces and color priority in the [monitor work record](agent-status.md). | Verify mixed states and read back live USB output. |
| USB-04 | Keep access after reboot and replug. | Install a udev rule for the USB-Ampel hidraw interface. Let systemd grant access to the active local login. | Verify the rule and simulate events for the light and an unrelated device. Replug after installation and check the account ACL. |
| USB-03 | Keep tests, documentation and release checks in this directory. | Use Python unittest, Ruff, Black, coverage.py and pinned check tools. Use the GitHub Actions workflow `usb-traffic-light.yml` at the repository root. | Run the checks from a clean clone. Check the release archive, checksum, SBOM and changelog. Record the hosted workflow status. |

Choose one Linux source distribution for all supported CPU architectures.
The Python application uses only the standard library.
Use GNU GPL v3 or later for the source.
Use Python 3.14 for the verification and release pipeline.

## Chronological status

| Time (CET) | Step | Result |
| --- | --- | --- |
| 16:37 | Identify device | Linux sees `0d50:0008`, USB serial string `63813` and release field `0.80`. |
| 16:39 | Check the protocol | Cleware's source and the device descriptor agree on three output bytes. |
| 16:40 | Set the project boundary | Keep all changes below the project directory and commit on `master`. |
| 16:43 | Verify Python control reports | Nine fixture tests passed. Linux denied the live write. |
| 16:45 | Render the diagrams | Chromium rendered both Mermaid views with all relationship labels. |
| 16:46 | Verify a clean clone | Lint, format, coverage, mutation and release artifact checks passed. |
| 16:53 | Test the attached light | The user granted access. HID reports confirmed the cycle, red plus yellow, off, and green. |
| 16:54 | Check persistent access | The staged udev rule tagged the light in a simulation. |
| 17:10 | Verify the installed rule | The root-owned system file matches the project file. The existing connection has yet to get the tag. |

## Resume here

All requirements pass. Release `usb-traffic-light-v0.4.1` is on GitHub. It contains monitor 0.3.1.
Monitor 0.3.1 fixes a false red from failed Codex sub-agents. See [review 2026-12-07](review_20261207.md).
The local monitor runs from the released archive in `~/.local/opt/cleware-traffic-light`.

No open items. The root workflow `.github/workflows/usb-traffic-light.yml` checks every push and pull request for this directory.

To check the light again:

1. Run `lsusb -d 0d50:0008` to check for the light.
2. Run `getfacl /dev/input/by-id/usb-Cleware_GmbH_USB-Ampel_63813-hidraw`. Look for your account with `rw-`.
3. Run `python3 traffic_light.py cycle`. Look for red, yellow, green, then off.
4. Run `python3 traffic_light.py flash 1 yellow --count 3`. Look for three yellow blinks, then off.
5. Run `.venv/bin/python agent_status.py --once --dry-run` to see the agent colors.

## Python checks

The first test run failed at import because the project had no controller module.
The implementation then passed all nine tests.
The fixture writes to a regular file and checks the bytes that would reach hidraw.
The CLI also ran with `--help` as a separate process. Coverage recorded 64 of 64 executable lines.
The live `cycle` command reached the correct device path. Linux denied access before the first report.

## CI and release decisions

Use one Linux archive for Python 3.14.10. The distro supplies the kernel HID driver.
The archive contains the controller, license and user documentation. Manual control uses the standard library. The optional monitor uses the pinned WebSocket dependency.
The dependency lock contains the development and lint tools. The release does not ship them.
The coverage gate counts all executable lines in `traffic_light.py` and `agent_status.py`.
Build scripts, checks and fixtures are development tools outside the released application.

The root workflow checks pushes to `master` and pull requests that change this directory.
The release job uses GitHub's `GH_TOKEN` from the workflow context. No project secrets are required.
It starts on tags such as `usb-traffic-light-v1.2.3`. Use the major, minor and patch rules in Semantic Versioning.
The changelog selects Conventional Commit subjects since the highest reachable previous release tag.
The prefix keeps the project tags apart from other projects in the monorepo. The job removes it before the build.

To release:

1. Update the release badge in `README.md` and commit.
2. Run `git tag usb-traffic-light-vX.Y.Z` and push the tag.
3. Wait for the release job. It builds the archive, checks it and creates the GitHub release.

Both Mermaid views rendered with Mermaid CLI 12.2.0 and Chromium.
They describe the Python process and the Linux HID driver observed on the host.
GitHub rendering and the hosted workflow run remain unverified in the directory checkout.

## Commit review

| Commit | Requirement | Findings and evidence |
| --- | --- | --- |
| `328bf1a66cd8f8ca0e16091562245382da1a9857` | USB-01 | USB identity and report sizes match sysfs. Cleware's source identifies the controller marker. The chip marking still needs a physical check. |
| `e7237c46d1eb620f128a0a9ad2c389a21253a76b` | USB-02 | The fixtures cover channel selection, short writes, flash rates, cycle cleanup and access errors. The live test initially lacked write access. The user granted access and the steady states passed. |
| `f9a7e2e5a4e656e999e224fdb9619886fd0616dd` | USB-03 | The clean clone passed dependency, lint, format, workflow syntax, coverage, mutation and archive checks. Hosted CI and release publishing remain unverified. |
| `fdea77dc41baf25ae0cf72027f02286061612fbd` | USB-02 | The live input reports confirm the requested steady states. The flash interval needs visual confirmation. |
| `281737ae2ce2ea2d5c5ceda4d05d91cbd6d12e52` | USB-04 | Rule simulation matched the light only. The clean clone passed the rule and workflow checks. The archive contained the rule and its checksum matched. |

The clean clone used Python 3.14.10 and installed all 22 pinned development dependencies.
The coverage gate counted 64 of 64 executable lines. The unit suite detected all six deliberate mutations.
The archive check ran the installed entry point from an extracted copy and verified its missing-device error.
The SHA-256 check matched the archive, SPDX SBOM and changelog.
The development dependency license metadata and bundled license text cover permissive, MPL 2.0 and GPL v3 licenses.
The release archive includes no development dependencies.

## Live hardware test

The user granted a temporary ACL and the controller accepted each command.
A separate process recorded six-byte HID input reports during each command.
Cleware's `GetSwitch` uses bits 0, 2 and 4 in the first byte for red, yellow and green.

| Command | Confirmed state | HID input |
| --- | --- | --- |
| `cycle` | Red, yellow, green, then off. | `8b`, `8e`, `9a`, `8a` in the first byte |
| `set red yellow` | Red and yellow together. | `8f 00 00 00 00 00` |
| `flash 0.5 yellow` | Steady yellow on 2026-12-04. The firmware ignores the hardware flash state. | `8e 00 00 00 00 00` |
| `flash 2 red yellow green` | Steady red, yellow and green for 10 s on 2026-12-04. | `9f 00 00 00 00 00` |
| Software `flash 1 yellow --count 30` | The owner saw the yellow blink. On for 1 s, then off for 1 s. | `8e` and `8a` changing about every second |
| `off` | All three channels off. | `8a 00 00 00 00 00` |
| `set green` | Green on at the end of the test. | `9a 00 00 00 00 00` |

## Persistent access test

The user asked to keep access across USB connections.
The rule matches only HID raw nodes with USB vendor `0d50` and product `0008`.
File number 70 loads before the system's seat access rule.
The `uaccess` tag grants an ACL to the active local login.
[systemd seat access](https://www.freedesktop.org/software/systemd/man/262/sd-login.html)

`udevadm verify` accepted the rule.
`udevadm test --extra-rules-dir` added `uaccess` to the attached light.
The same check before the rule did not add that tag.
The rule did not match the attached Dell dock HID node.
The user installed and reloaded the rule. The installed file matches the project file and passes `udevadm verify`.
After a replug on 2026-12-04 the node had the `uaccess` and `seat` tags and an ACL for the account. The replug test passed.
