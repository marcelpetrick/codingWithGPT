# LinkedIn sent invitation cleanup (Playwright)

This script withdraws pending connection requests that you sent on LinkedIn. It clicks through the web page for you, so you do not have to withdraw each request by hand.

**Warning:** LinkedIn does not support this script. Automated use can violate the LinkedIn Terms of Service and can lead to account restrictions. Use it at your own risk and at low volume.

## Requirements

- Linux (tested on Manjaro)
- Node.js (tested with 24.x LTS) and npm
- Playwright 1.66.0 (pinned in `package.json`)

## Install

```sh
npm ci
npx playwright install chromium
```

If Chromium does not start on Manjaro or Arch, install the system libraries:

```sh
sudo pacman -S nss gtk3 libx11 libxcomposite libxdamage libxrandr libgbm pango alsa-lib
```

## Run

1. Start the script:
   ```sh
   node withdraw.js
   ```
2. Log in to LinkedIn in the browser window.
3. Press Enter in the terminal.
4. Wait for the `Done` log line.
5. Stop the script with Ctrl+C.

The script opens the page of sent invitations and withdraws up to 10 requests per run. It waits 1 to 3 seconds at random between actions, and 5 more seconds after every fifth withdrawal. It stops at the first failed withdrawal or when it finds no more buttons.

Each log line has a timestamp, a message and details, for example the number of successful withdrawals.

## Configuration

Edit `withdraw.js`:

| Item | Default | Effect |
| --- | --- | --- |
| `MAX_WITHDRAWALS` | `10` | Maximum withdrawals per run |
| `randomDelay(min, max)` | `1000`, `3000` | Random pause in milliseconds |

## Known limits

- The script depends on the LinkedIn page layout and texts. A change of the page can break it.
- It finds buttons by the text `Withdraw` or `Zurückziehen`. However, it first waits for the English text `Manage invitations`, so a German page can time out.
- To confirm, it clicks the last matching button on the page. It does not check that a confirmation dialog is open.
- You must log in on every run. The script does not save the session.
- The script does not close the browser.
