/*
 * The desk (OS view) on a 1440x900 desktop: the default layout, every app, the Console,
 * window handling by keyboard, reduced motion, and accessibility scans.
 */
import { expect, test, type Page } from '@playwright/test';
import { identity } from '../src/content/site';
import { registry } from '../src/os/registry';
import { box, keyBarButton, openDesk, seriousViolations, snap, thirdParty, watch } from './helpers';

test.use({ viewport: { width: 1440, height: 900 } });

/** Open an app from the launcher. The Listing needs a symbol, so it is typed. */
async function launch(page: Page, mnemonic: string): Promise<void> {
  if (mnemonic === 'LST') {
    const line = page.getByRole('textbox', { name: 'Command line' });
    await line.fill('LST MMSIM GO');
    await line.press('Enter');
    return;
  }
  await keyBarButton(page, mnemonic).click();
}

/** The window of an app. The Listing adds the symbol to its title. */
function windowOf(page: Page, title: string) {
  return page.getByRole('dialog', { name: title === 'Listing' ? /^Listing/ : title, exact: title !== 'Listing' });
}

test.describe('desk at load', () => {
  test('shows the tear sheet, the tape and the market maker poster', async ({ page, baseURL }) => {
    const seen = watch(page);
    await openDesk(page);

    const sheet = page.getByRole('dialog', { name: 'Tear Sheet', exact: true });
    await expect(sheet.getByRole('heading', { name: identity.name })).toBeVisible();
    await expect(sheet.getByText(identity.headline)).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Tape', exact: true }).getByRole('table')).toBeVisible();
    await expect(
      page.getByRole('dialog', { name: 'Market Maker', exact: true }).getByRole('button', { name: 'Run toy model' }),
    ).toBeVisible();
    await expect(page.locator('#plain-root')).toBeHidden();

    // Every window sits inside the workspace.
    const desk = await box(page.getByRole('main', { name: 'Desk' }));
    for (const dialog of await page.getByRole('dialog').all()) {
      const frame = await box(dialog);
      expect(frame.x).toBeGreaterThanOrEqual(desk.x);
      expect(frame.y).toBeGreaterThanOrEqual(desk.y);
      expect(frame.x + frame.width).toBeLessThanOrEqual(desk.x + desk.width);
      expect(frame.y + frame.height).toBeLessThanOrEqual(desk.y + desk.height);
    }

    await page.waitForLoadState('networkidle');
    await fontsReady(page);
    expect(thirdParty(seen.requests, baseURL ?? '')).toEqual([]);
    expect(seen.errors).toEqual([]);
    await snap(page, 'os-1440x900');
  });

  test('has no serious or critical axe violations, in both themes', async ({ page }) => {
    await openDesk(page);
    await page.waitForLoadState('networkidle');
    expect(await seriousViolations(page)).toEqual([]);

    await page.getByRole('button', { name: 'Paper', exact: true }).click();
    await expect(page.locator('.os-shell')).toHaveAttribute('data-theme', 'paper');
    expect(await seriousViolations(page)).toEqual([]);
    await snap(page, 'os-1440x900-paper');
  });

  test('opens the tear sheet alone and maximised at 1024x768', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await openDesk(page);
    await expect(page.getByRole('dialog')).toHaveCount(1);
    const desk = await box(page.getByRole('main', { name: 'Desk' }));
    const frame = await box(page.getByRole('dialog', { name: 'Tear Sheet', exact: true }));
    expect(frame.width).toBeGreaterThan(desk.width - 40);
    await snap(page, 'os-1024x768');
  });
});

test.describe('apps', () => {
  for (const app of registry) {
    test(`${app.title} opens from the launcher without a console error`, async ({ page, baseURL }) => {
      const seen = watch(page);
      await openDesk(page);
      await launch(page, app.mnemonic);

      const frame = windowOf(page, app.title);
      await expect(frame).toBeVisible();
      await expect(frame).toHaveAttribute('data-focused', 'true');
      // The app has loaded: its own heading is there and the loading note is gone.
      await expect(frame.getByText('Loading.', { exact: true })).toHaveCount(0);
      await expect(frame.getByRole('heading').nth(1)).toBeAttached();
      await expect(frame.locator('.os-window__body')).not.toBeEmpty();
      await expect(frame.getByRole('alert')).toHaveCount(0);

      // The address names the app, so the link can be shared.
      await expect(page).toHaveURL(new RegExp(`#/app/${app.id}`));

      await page.waitForLoadState('networkidle');
      await fontsReady(page);
      expect(thirdParty(seen.requests, baseURL ?? '')).toEqual([]);
      expect(seen.errors).toEqual([]);
      await snap(page, `app-${app.id}`);
    });

    test(`${app.title} opens from a deep link`, async ({ page }) => {
      const seen = watch(page);
      const args = app.id === 'viewer' ? '?sym=CHESS' : '';
      await openDesk(page, `/#/app/${app.id}${args}`);
      const frame = windowOf(page, app.title);
      await expect(frame).toBeVisible();
      await expect(frame).toHaveAttribute('data-focused', 'true');
      expect(seen.errors).toEqual([]);
    });
  }

  test('the market maker runs its toy model and the chess demo plays', async ({ page }) => {
    const seen = watch(page);
    await openDesk(page);

    await launch(page, 'MM');
    const maker = page.getByRole('dialog', { name: 'Market Maker', exact: true });
    await maker.getByRole('button', { name: 'Maximise' }).click();
    await maker.getByRole('button', { name: 'Run toy model' }).click();
    await expect(maker.getByRole('button', { name: 'Step', exact: true })).toBeVisible();
    await maker.getByRole('button', { name: 'Step', exact: true }).click();
    await expect(maker.getByRole('table').first()).toBeVisible();
    await page.waitForTimeout(2000);
    await snap(page, 'app-orderbook-running');

    await launch(page, 'CHESS');
    const chess = page.getByRole('dialog', { name: 'Chess', exact: true });
    await chess.getByRole('button', { name: 'Maximise' }).click();
    await chess.getByRole('button', { name: 'Run browser demo' }).click();
    await expect(chess.getByRole('grid')).toBeVisible();
    // The engine plays itself: the move list fills.
    await expect(chess.getByRole('listitem').first()).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(2500);
    await snap(page, 'app-chess-running');
    expect(seen.errors).toEqual([]);
  });

  test('the cabinet opens a file in the listing', async ({ page }) => {
    await openDesk(page);
    await launch(page, 'CAB');
    const cabinet = page.getByRole('dialog', { name: 'Cabinet', exact: true });
    const tree = cabinet.getByRole('tree');
    await expect(tree).toBeVisible();
    await tree.getByRole('treeitem', { name: /^tearsheet\.txt/ }).click();
    await page.keyboard.press('Enter');
    const listing = page.getByRole('dialog', { name: /^Listing/ });
    await expect(listing).toBeVisible();
    await expect(listing.getByText(identity.headline)).toBeVisible();
  });

  test('the cabinet opens the demo of an instrument', async ({ page }) => {
    await openDesk(page);
    await launch(page, 'CAB');
    const cabinet = page.getByRole('dialog', { name: 'Cabinet', exact: true });
    for (const [file, demo] of [
      ['orbit.inst', 'Orbit'],
      ['mmsim.inst', 'Market Maker'],
      ['chess.inst', 'Chess'],
    ] as const) {
      // The demo opens on top, so bring the Cabinet back first.
      await launch(page, 'CAB');
      await cabinet.getByRole('treeitem', { name: new RegExp(`^${file.replace('.', '[.]')}`) }).click();
      await cabinet.getByRole('button', { name: `Open ${demo}` }).click();
      await expect(page.getByRole('dialog', { name: demo, exact: true })).toHaveAttribute('data-focused', 'true');
    }
  });

  test('the watchlist opens a listing, and the listing opens its demo', async ({ page }) => {
    await openDesk(page);
    await page.getByRole('complementary', { name: 'Watchlist' }).getByRole('button', { name: /^CHESS/ }).click();
    const listing = page.getByRole('dialog', { name: /^Listing/ });
    await expect(listing).toBeVisible();
    await listing.getByRole('button', { name: 'Open Chess' }).click();
    await expect(page.getByRole('dialog', { name: 'Chess', exact: true })).toHaveAttribute('data-focused', 'true');
  });
});

test.describe('console', () => {
  test('runs help and opens an app', async ({ page }) => {
    const seen = watch(page);
    await openDesk(page);
    await launch(page, 'CLI');
    const consoleWindow = page.getByRole('dialog', { name: 'Console', exact: true });
    const input = consoleWindow.getByRole('textbox', { name: 'Console command' });
    const log = consoleWindow.getByRole('log', { name: 'Console output' });
    await expect(log).toContainText('Console ready. Type help for the list.');

    await input.fill('help');
    await input.press('Enter');
    await expect(log).toContainText('Commands');
    await expect(log).toContainText('quote SYM');
    await snap(page, 'app-terminal-help');

    await input.fill('chess go');
    await input.press('Enter');
    await expect(log).toContainText('Opened Chess.');
    await expect(page.getByRole('dialog', { name: 'Chess', exact: true })).toBeVisible();

    // Window commands go to the shell.
    await page.getByRole('dialog', { name: 'Console', exact: true }).getByRole('textbox', { name: 'Console command' }).fill('LST MMSIM');
    await page.keyboard.press('Enter');
    await expect(log).toContainText('Opened Listing: MMSIM.');
    await expect(page.getByRole('dialog', { name: /^Listing/ })).toBeVisible();
    expect(seen.errors).toEqual([]);
  });

  test('opens every app by its mnemonic', async ({ page }) => {
    const seen = watch(page);
    await openDesk(page);
    await launch(page, 'CLI');
    const consoleWindow = page.getByRole('dialog', { name: 'Console', exact: true });
    const input = consoleWindow.getByRole('textbox', { name: 'Console command' });
    const log = consoleWindow.getByRole('log', { name: 'Console output' });
    for (const app of registry) {
      const listing = app.id === 'viewer';
      // "tape" alone prints the results in the Console. With GO it opens the app.
      await input.fill(listing ? `${app.mnemonic} ORBIT GO` : `${app.mnemonic} GO`);
      await input.press('Enter');
      await expect(log).toContainText(listing ? 'Opened Listing: ORBIT.' : `Opened ${app.title}.`);
      await expect(windowOf(page, app.title)).toBeVisible();
    }
    await expect(page.getByRole('dialog')).toHaveCount(registry.length);
    expect(seen.errors).toEqual([]);
  });

  test('Tab is never trapped in the console', async ({ page }) => {
    await openDesk(page);
    await launch(page, 'CLI');
    const consoleWindow = page.getByRole('dialog', { name: 'Console', exact: true });
    const input = consoleWindow.getByRole('textbox', { name: 'Console command' });
    await input.focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(input).not.toBeFocused();
  });
});

test.describe('windows by keyboard only', () => {
  test('focus, move, snap and close a window', async ({ page }) => {
    await openDesk(page);
    const sheet = page.getByRole('dialog', { name: 'Tear Sheet', exact: true });
    const tape = page.getByRole('dialog', { name: 'Tape', exact: true });

    // Open the launcher with a chord and focus the Tape from it.
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('textbox', { name: 'Command line' })).toBeFocused();
    await page.keyboard.type('TAPE');
    await page.keyboard.press('Enter');
    await expect(tape).toHaveAttribute('data-focused', 'true');

    // Cycle on to the next window and back again.
    await page.keyboard.press('Alt+Period');
    await expect(tape).toHaveAttribute('data-focused', 'false');
    await page.keyboard.press('Alt+Comma');
    await expect(tape).toHaveAttribute('data-focused', 'true');
    await expect(tape).toBeFocused();

    // Move mode: arrows move by 16 pixels.
    const before = await box(tape);
    await page.keyboard.press('Alt+m');
    await expect(tape.getByRole('button', { name: 'Move window' })).toHaveAttribute('aria-pressed', 'true');
    await expect(tape.getByText('Moving. Arrows move')).toBeVisible();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowDown');
    const moved = await box(tape);
    expect(moved.x).toBe(before.x - 32);
    expect(moved.y).toBe(before.y + 16);
    await snap(page, 'os-move-mode');

    // Snap to the left half, still in move mode, then drop.
    const desk = await box(page.getByRole('main', { name: 'Desk' }));
    await page.keyboard.press('Shift+ArrowLeft');
    await expect(tape).toHaveAttribute('data-snap', 'left');
    const snapped = await box(tape);
    expect(snapped.x).toBeLessThan(desk.x + 20);
    expect(snapped.width).toBeLessThan(desk.width / 2 + 1);
    expect(snapped.height).toBeGreaterThan(desk.height - 40);
    await page.keyboard.press('Enter');
    await expect(tape.getByRole('button', { name: 'Move window' })).toHaveAttribute('aria-pressed', 'false');

    // The buttons do the same by keyboard: Tab to "Maximise" and press it.
    await tape.getByRole('button', { name: 'Maximise' }).focus();
    await page.keyboard.press('Enter');
    await expect(tape).toHaveAttribute('data-snap', 'max');
    await expect(tape.getByRole('button', { name: 'Restore' })).toBeVisible();

    // Close it. Focus stays on the desk, on the next window.
    await page.keyboard.press('Alt+w');
    await expect(tape).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(2);
    const active = await page.evaluate(() => document.activeElement?.getAttribute('role'));
    expect(active).toBe('dialog');
    await expect(sheet).toBeVisible();
  });

  test('Tab leaves a window and reaches the command line', async ({ page }) => {
    await openDesk(page);
    await page.getByRole('dialog', { name: 'Tear Sheet', exact: true }).focus();
    const line = page.getByRole('textbox', { name: 'Command line' });
    let reached = false;
    for (let presses = 0; presses < 120 && !reached; presses += 1) {
      await page.keyboard.press('Tab');
      reached = await line.evaluate((element) => element === document.activeElement);
    }
    expect(reached).toBe(true);
  });

  test('the shortcut list opens and closes', async ({ page }) => {
    await openDesk(page);
    await page.getByRole('button', { name: 'Shortcuts' }).click();
    const list = page.getByRole('dialog', { name: /shortcuts/i });
    await expect(list).toBeVisible();
    await expect(list.getByText('Move window').first()).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
    await snap(page, 'os-shortcuts');
    await page.keyboard.press('Escape');
    await expect(list).toHaveCount(0);
  });
});

test.describe('views', () => {
  test('switch both ways without a reload', async ({ page }) => {
    await openDesk(page);
    await page.getByRole('button', { name: 'Plain view', exact: true }).first().click();
    await expect(page.locator('html')).toHaveAttribute('data-view', 'plain');
    await expect(page.getByRole('heading', { level: 1, name: identity.name })).toBeVisible();
    await expect(page.locator('#os-root')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Desktop view' })).toBeFocused();

    await page.getByRole('button', { name: 'Desktop view' }).click();
    await expect(page.getByRole('dialog', { name: 'Tear Sheet', exact: true })).toBeVisible();
    await expect(page.locator('#plain-root')).toBeHidden();

    // The same switch by keyboard, from both sides.
    await page.keyboard.press('Alt+p');
    await expect(page.locator('html')).toHaveAttribute('data-view', 'plain');
    await page.keyboard.press('Alt+p');
    await expect(page.locator('html')).toHaveAttribute('data-view', 'os');
    await expect(page.getByRole('dialog', { name: 'Tear Sheet', exact: true })).toBeVisible();
  });

  test('the PLAIN mnemonic opens the plain view', async ({ page }) => {
    await openDesk(page);
    await keyBarButton(page, 'PLAIN').click();
    await expect(page.locator('html')).toHaveAttribute('data-view', 'plain');
  });
});

test.describe('motion', () => {
  test('reduced motion keeps the board still', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openDesk(page);
    const board = page.locator('.os-board__cells');
    const first = await board.innerText();
    await expect(page.getByRole('button', { name: 'Pause board' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeVisible();
    // Longer than one step of the moving board.
    await page.waitForTimeout(4600);
    expect(await board.innerText()).toBe(first);

    // Nothing on the desk animates or transitions.
    const moving = await page.evaluate(() =>
      [...document.querySelectorAll('#os-root *')].filter((element) => {
        const style = getComputedStyle(element);
        // The reduced-motion reset leaves a duration of a hundredth of a millisecond.
        const animated = style.animationName !== 'none' && parseFloat(style.animationDuration) > 0.001;
        const eased = style.transitionDuration.split(',').some((part) => parseFloat(part) > 0.001);
        return animated || eased;
      }).length,
    );
    expect(moving).toBe(0);

    // The button steps the board by hand.
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    expect(await board.innerText()).not.toBe(first);
  });

  test('with motion allowed the board steps and can be paused', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await openDesk(page);
    const board = page.locator('.os-board__cells');
    const first = await board.innerText();
    await expect(page.getByRole('button', { name: 'Pause board' })).toBeVisible();
    await expect.poll(() => board.innerText(), { timeout: 9000 }).not.toBe(first);
    await page.getByRole('button', { name: 'Pause board' }).click();
    await expect(page.getByRole('button', { name: 'Run board' })).toBeVisible();
    const paused = await board.innerText();
    await page.waitForTimeout(4600);
    expect(await board.innerText()).toBe(paused);
  });
});

test.describe('accessibility with the demos open', () => {
  test('market maker and chess windows have no serious or critical axe violations', async ({ page }) => {
    await openDesk(page);

    await launch(page, 'MM');
    const maker = page.getByRole('dialog', { name: 'Market Maker', exact: true });
    await maker.getByRole('button', { name: 'Run toy model' }).click();
    await expect(maker.getByRole('button', { name: 'Step', exact: true })).toBeVisible();
    await maker.getByRole('button', { name: 'Step', exact: true }).click();

    await launch(page, 'CHESS');
    const chess = page.getByRole('dialog', { name: 'Chess', exact: true });
    await expect(chess.getByRole('button', { name: 'Run browser demo' })).toBeVisible();
    // Poster states first, then the running demos.
    expect(await seriousViolations(page)).toEqual([]);

    await chess.getByRole('button', { name: 'Run browser demo' }).click();
    await expect(chess.getByRole('grid')).toBeVisible();
    await expect(chess.getByRole('listitem').first()).toBeVisible({ timeout: 15_000 });
    expect(await seriousViolations(page)).toEqual([]);

    // Each demo on top and maximised, in the paper theme too.
    await page.getByRole('button', { name: 'Paper', exact: true }).click();
    await chess.getByRole('button', { name: 'Maximise' }).click();
    expect(await seriousViolations(page)).toEqual([]);
    await launch(page, 'MM');
    await maker.getByRole('button', { name: 'Maximise' }).click();
    expect(await seriousViolations(page)).toEqual([]);
  });
});

/** Wait for web fonts, so screenshots show the real faces. */
async function fontsReady(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}
