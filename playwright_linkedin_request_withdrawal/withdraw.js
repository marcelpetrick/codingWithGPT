const { chromium } = require('playwright');

const MAX_WITHDRAWALS = 10;

function log(msg, meta = {}) {
  const ts = new Date().toISOString();
  console.log(`[${ts}] ${msg}`, meta);
}

function randomDelay(min = 1000, max = 3000) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

async function sleep(page, label = '') {
  const delay = randomDelay();
  log(`sleep ${label}`, { delay });
  await page.waitForTimeout(delay);
}

// ---------- CORE ----------

async function waitForPageReady(page) {
  log('Waiting for invitation list (robust mode)');

  // Force render
  await page.mouse.wheel(0, 2000);
  await page.waitForTimeout(1500);

  // Wait until ANY button contains withdraw text (works for both page languages)
  await page.waitForFunction(() => {
    const buttons = Array.from(document.querySelectorAll('button'));

    return buttons.some(btn => {
      const text = btn.textContent || '';
      return text.includes('Withdraw') || text.includes('Zurückziehen');
    });
  }, undefined, { timeout: 15000 });

  log('Invitation list ready');
}

async function findWithdrawButtons(scope) {
  const buttons = scope.locator('button');

  const result = [];
  const count = await buttons.count();

  for (let i = 0; i < count; i++) {
    const btn = buttons.nth(i);

    const text = await btn.textContent().catch(() => '');

    if (!text) continue;

    if (text.includes('Withdraw') || text.includes('Zurückziehen')) {
      result.push(btn);
    }
  }

  log('Filtered withdraw buttons', { found: result.length });

  return result;
}

async function withdrawOne(page) {
  const buttons = await findWithdrawButtons(page);

  if (buttons.length === 0) {
    log('No withdraw buttons found');
    return 'none';
  }

  const btn = buttons[0];

  try {
    log('Click withdraw');

    await btn.scrollIntoViewIfNeeded();
    await btn.click();

    await sleep(page, 'after click');

    // confirm button (same label), only inside the confirmation dialog
    const dialog = page.getByRole('dialog').or(page.getByRole('alertdialog'))
      .filter({ hasText: /Withdraw|Zurückziehen/ }).last();
    await dialog.waitFor({ state: 'visible', timeout: 10000 });
    const confirmButtons = await findWithdrawButtons(dialog);

    if (confirmButtons.length === 0) {
      throw new Error('No withdraw button in the confirmation dialog');
    }

    const confirm = confirmButtons[confirmButtons.length - 1];

    log('Click confirm');

    await confirm.click();

    await dialog.waitFor({ state: 'hidden', timeout: 10000 });
    await sleep(page, 'after confirm');

    return 'ok';

  } catch (err) {
    log('Withdraw failed', { error: err.message });
    return 'failed';
  }
}

// ---------- MAIN ----------

async function main() {
  const browser = await chromium.launch({
    headless: false,
    slowMo: 200
  });

  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    log('Opening login');
    await page.goto('https://www.linkedin.com/login');

    log('Login manually, then press ENTER');
    await new Promise(resolve => process.stdin.once('data', resolve));

    log('Go to sent invites');
    await page.goto('https://www.linkedin.com/mynetwork/invitation-manager/sent/');

    await waitForPageReady(page);

    let success = 0;

    while (success < MAX_WITHDRAWALS) {
      log('Attempt', { success });

      const result = await withdrawOne(page);

      if (result === 'failed') process.exitCode = 1;
      if (result !== 'ok') break;

      success++;

      await page.mouse.wheel(0, 1200);
      await sleep(page, 'between');

      if (success % 5 === 0) {
        log('Cooldown');
        await page.waitForTimeout(5000);
      }
    }

    log('Done', { success });

  } catch (err) {
    log('Fatal error', { error: err.message });
    process.exitCode = 1;
  } finally {
    process.stdin.pause(); // lets Node.js exit
    await browser.close();
  }
}

if (require.main === module) {
  main().catch(err => {
    log('Fatal error', { error: err.message });
    process.exitCode = 1;
  });
}

module.exports = { waitForPageReady, withdrawOne };
