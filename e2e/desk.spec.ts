/*
 * The desk (OS view) on a 1440x900 desktop: the first screen, the dock, the desktop icons,
 * every app, the Console, window handling by keyboard, reduced motion, and accessibility scans.
 */
import { expect, test, type Page } from '@playwright/test';
import { headlineResults, identity } from '../src/content/site';
import { registry } from '../src/os/registry';
import {
  box,
  dock,
  dockTile,
  openDesk,
  openLauncher,
  seriousViolations,
  snap,
  thirdParty,
  watch,
} from './helpers';

test.use({ viewport: { width: 1440, height: 900 } });

/** Open an app from its dock tile, by mnemonic. */
async function launch(page: Page, mnemonic: string): Promise<void> {
  const app = registry.find((item) => item.mnemonic === mnemonic);
  if (!app) {
    throw new Error(`No app with the mnemonic "${mnemonic}".`);
  }
  await dockTile(page, app.title).click();
}

/** Run one line in the launcher. */
async function go(page: Page, line: string): Promise<void> {
  const input = await openLauncher(page);
  await input.fill(line);
  await input.press('Enter');
}

/** The window of an app. The Listing adds the file or symbol to its title. */
function windowOf(page: Page, title: string) {
  return page.getByRole('dialog', { name: title === 'Listing' ? /^Listing/ : title, exact: title !== 'Listing' });
}

/** Every window sits inside the workspace, clear of the status bar and the dock. */
async function expectWindowsInsideDesk(page: Page): Promise<void> {
  const desk = await box(page.getByRole('main', { name: 'Desk' }));
  const bar = await box(dock(page));
  for (const dialog of await page.getByRole('main', { name: 'Desk' }).getByRole('dialog').all()) {
    const frame = await box(dialog);
    expect(frame.x).toBeGreaterThanOrEqual(desk.x);
    expect(frame.y).toBeGreaterThanOrEqual(desk.y);
    expect(frame.x + frame.width).toBeLessThanOrEqual(desk.x + desk.width);
    expect(frame.y + frame.height).toBeLessThanOrEqual(desk.y + desk.height);
    expect(frame.y + frame.height).toBeLessThanOrEqual(bar.y);
  }
}

test.describe('desk at load', () => {
  test('shows the Console ticket card and the Tear Sheet over the wallpaper', async ({ page, baseURL }) => {
    const seen = watch(page);
    await openDesk(page);

    const sheet = page.getByRole('dialog', { name: 'Tear Sheet', exact: true });
    const consoleWindow = page.getByRole('dialog', { name: 'Console', exact: true });
    await expect(page.getByRole('main', { name: 'Desk' }).getByRole('dialog')).toHaveCount(2);
    await expect(sheet).toHaveAttribute('data-focused', 'true');
    await expect(sheet.getByRole('heading', { name: identity.name })).toBeVisible();
    await expect(sheet.getByText(identity.headline)).toBeVisible();
    await expect(sheet.getByRole('heading', { name: 'Book' })).toBeAttached();

    // The Console has run "ticket": the echo, the card with the emblem, the closing line.
    const log = consoleWindow.getByRole('log', { name: 'Console output' });
    await expect(log).toContainText('desk:/ > ticket');
    const card = log.locator('.terminal-ticket');
    await expect(card).toHaveCount(1);
    await expect(card.locator('svg').first()).toBeVisible();
    expect(await card.locator('svg rect').count()).toBeGreaterThan(20);
    await expect(card.getByText('RS DESK')).toBeVisible();
    await expect(card.getByRole('term').first()).toHaveText('ROLE');
    for (const result of headlineResults) {
      await expect(card).toContainText(result.event);
    }
    await expect(card.getByRole('link', { name: identity.email })).toHaveAttribute('href', `mailto:${identity.email}`);
    await expect(log).toContainText('Type help for the list. Try MM GO or CHESS GO.');
    // The card starts at the top of the log: the emblem is in view.
    expect(await log.evaluate((element) => element.scrollTop)).toBe(0);
    // The desk does not take keyboard focus at load.
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);

    // The places from the retro addendum.
    expect(await box(consoleWindow)).toEqual({ x: 120, y: 56, width: 556, height: 520 });
    expect(await box(sheet)).toEqual({ x: 692, y: 56, width: 636, height: 752 });
    await expectWindowsInsideDesk(page);

    // The wallpaper is behind everything and hidden from assistive technology.
    const wallpaper = page.locator('.os-wallpaper');
    await expect(wallpaper).toHaveAttribute('aria-hidden', 'true');
    expect(await wallpaper.locator('svg rect').count()).toBeGreaterThan(300);
    expect(await box(wallpaper)).toEqual({ x: 0, y: 0, width: 1440, height: 900 });

    // The old rail, command line strip and key bar are gone.
    await expect(page.getByRole('complementary', { name: 'Watchlist' })).toHaveCount(0);
    await expect(page.getByRole('textbox', { name: 'Command line' })).toHaveCount(0);
    await expect(page.locator('#plain-root')).toBeHidden();

    await page.waitForLoadState('networkidle');
    await fontsReady(page);
    // The pixel face is in use, from this site.
    expect(await page.evaluate(() => document.fonts.check('400 20px "Pixelify Sans Variable"'))).toBe(true);
    expect(seen.requests.some((url) => /pixelify-sans-latin-wght/.test(url))).toBe(true);
    expect(seen.requests.filter((url) => /pixelify-sans-(cyrillic|latin-ext)/.test(url))).toEqual([]);
    expect(thirdParty(seen.requests, baseURL ?? '')).toEqual([]);
    expect(seen.errors).toEqual([]);
    await snap(page, 'desk-1440x900');
  });

  test('has no serious or critical axe violations, in both themes', async ({ page }) => {
    await openDesk(page);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('.terminal-ticket')).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);

    await page.getByRole('button', { name: 'Paper', exact: true }).click();
    await expect(page.locator('.os-shell')).toHaveAttribute('data-theme', 'paper');
    expect(await seriousViolations(page)).toEqual([]);
    await snap(page, 'desk-1440x900-paper');
  });

  test('has no serious or critical axe violations with the launcher and a dock label showing', async ({ page }) => {
    await openDesk(page);
    await openLauncher(page);
    expect(await seriousViolations(page)).toEqual([]);
    await page.keyboard.press('Escape');
    await dockTile(page, 'Market Maker').focus();
    await page.keyboard.press('ArrowRight');
    await expect(dockTile(page, 'Chess').locator('.os-dock__tip')).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test('shows the same first screen at 1024x768, with the emblem above the lines', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await openDesk(page);
    const sheet = page.getByRole('dialog', { name: 'Tear Sheet', exact: true });
    const consoleWindow = page.getByRole('dialog', { name: 'Console', exact: true });
    await expect(page.getByRole('main', { name: 'Desk' }).getByRole('dialog')).toHaveCount(2);
    await expect(sheet).toHaveAttribute('data-focused', 'true');
    expect(await box(consoleWindow)).toEqual({ x: 112, y: 52, width: 400, height: 452 });
    expect(await box(sheet)).toEqual({ x: 524, y: 52, width: 488, height: 636 });
    await expectWindowsInsideDesk(page);

    const card = consoleWindow.locator('.terminal-ticket');
    const emblem = await box(card.locator('svg').first());
    const firstKey = await box(card.getByRole('term').first());
    expect(emblem.y + emblem.height).toBeLessThanOrEqual(firstKey.y);

    // The whole status bar and the whole dock fit the page.
    const bar = await box(page.getByRole('banner'));
    const clock = await box(page.locator('.os-bar__clock'));
    expect(clock.x + clock.width).toBeLessThanOrEqual(bar.x + bar.width);
    const tiles = await box(dock(page));
    expect(tiles.x).toBeGreaterThanOrEqual(0);
    expect(tiles.x + tiles.width).toBeLessThanOrEqual(1024);
    // One board cell here, and no tick readout.
    await expect(page.locator('.os-board__cell:visible')).toHaveCount(1);
    await expect(page.locator('.os-bar__tick')).toBeHidden();

    await page.waitForLoadState('networkidle');
    await fontsReady(page);
    expect(await seriousViolations(page)).toEqual([]);
    await snap(page, 'desk-1024x768');
  });
});

test.describe('status bar', () => {
  test('names the focused window, the session and the London time', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await openDesk(page);
    const bar = page.getByRole('banner');
    await expect(bar.getByRole('heading', { level: 1, name: 'RS DESK' })).toBeVisible();
    await expect(bar.locator('.os-bar__active')).toContainText('Tear Sheet');
    await expect(bar.getByText(/^SESSION (OPEN|CLOSED)/)).toBeVisible();
    await expect(bar.getByText(/^TICK \d+\.\d MS$/)).toBeVisible({ timeout: 5000 });
    await expect(bar.locator('.os-board__cell:visible')).toHaveCount(2);
    await expect(bar.getByText(/^\d\d:\d\d$/)).toBeVisible();
    await expect(bar.getByText(/SND|CRT/)).toHaveCount(0);

    await launch(page, 'MM');
    await expect(bar.locator('.os-bar__active')).toContainText('Market Maker');
  });
});

test.describe('dock', () => {
  test('has the launcher and one tile for each of the nine apps, with running marks', async ({ page }) => {
    await openDesk(page);
    const names = await dock(page)
      .getByRole('button')
      .evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')));
    expect(names).toEqual([
      'Launcher',
      'Tear Sheet, TS, running',
      'Console, CLI, running',
      'Cabinet, CAB',
      'Listing, LST',
      'Tape, TAPE',
      'Market Maker, MM',
      'Chess, CHESS',
      'Orbit, ORB',
      'Contact, MAIL',
    ]);
    expect(names).toHaveLength(registry.length + 1);
    // Every tile draws its pixel icon.
    for (const app of registry) {
      expect(await dockTile(page, app.title).locator('svg rect').count()).toBeGreaterThan(3);
    }
    // 44 pixel tiles in a 56 pixel bar, 8 pixels above the bottom edge, in the centre.
    const bar = await box(dock(page));
    expect(bar.height).toBe(56);
    expect(bar.y + bar.height).toBe(900 - 8);
    expect(Math.abs(bar.x + bar.width / 2 - 720)).toBeLessThanOrEqual(1);
    expect(await box(dockTile(page, 'Chess'))).toMatchObject({ width: 44, height: 44 });
  });

  test('shows the label of a tile on hover and on keyboard focus, and Esc hides it', async ({ page }) => {
    await openDesk(page);
    const tile = dockTile(page, 'Market Maker');
    const tip = tile.locator('.os-dock__tip');
    await expect(tip).toBeHidden();
    await tile.hover();
    await expect(tip).toBeVisible();
    await expect(tip).toHaveText('Market MakerMM');
    await page.mouse.move(10, 300);
    await expect(tip).toBeHidden();

    // By keyboard: the dock is one Tab stop and the arrows move inside it.
    await dock(page).getByRole('button', { name: 'Launcher', exact: true }).focus();
    await page.keyboard.press('End');
    await expect(dockTile(page, 'Contact')).toBeFocused();
    await expect(dockTile(page, 'Contact').locator('.os-dock__tip')).toBeVisible();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowRight');
    await expect(dockTile(page, 'Tear Sheet')).toBeFocused();
    for (let presses = 0; presses < 5; presses += 1) {
      await page.keyboard.press('ArrowRight');
    }
    await expect(tile).toBeFocused();
    await expect(tip).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tip).toBeHidden();
    await page.keyboard.press('ArrowRight');
    await expect(dockTile(page, 'Chess').locator('.os-dock__tip')).toBeVisible();
    await snap(page, 'desk-dock-label');

    // Enter opens the focused tile. One more Tab leaves the dock.
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Chess', exact: true })).toBeFocused();
    await dockTile(page, 'Chess').focus();
    await page.keyboard.press('Tab');
    expect(await dock(page).evaluate((element) => element.contains(document.activeElement))).toBe(false);
  });

  test('the launcher opens from the GO tile and from Ctrl+K, and Esc closes it', async ({ page }) => {
    await openDesk(page);
    const launcher = page.getByRole('dialog', { name: 'Launcher', exact: true });
    const tile = dock(page).getByRole('button', { name: 'Launcher', exact: true });
    await tile.click();
    await expect(launcher).toBeVisible();
    await expect(launcher.getByRole('textbox', { name: 'Command line' })).toBeFocused();
    await expect(launcher.getByRole('navigation', { name: 'Apps' }).getByRole('button')).toHaveCount(registry.length + 1);
    const frame = await box(launcher);
    expect(frame.width).toBe(560);
    expect(Math.abs(frame.x + frame.width / 2 - 720)).toBeLessThanOrEqual(1);
    await snap(page, 'desk-launcher');
    await page.keyboard.press('Escape');
    await expect(launcher).toHaveCount(0);
    await expect(tile).toBeFocused();

    await page.keyboard.press('Control+k');
    await expect(launcher.getByRole('textbox', { name: 'Command line' })).toBeFocused();
    await page.keyboard.type('ORB GO');
    await page.keyboard.press('Enter');
    await expect(launcher).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: 'Orbit', exact: true })).toBeFocused();
  });
});

test.describe('desktop icons', () => {
  test('open their file in the Listing or their folder in the Cabinet', async ({ page }) => {
    const seen = watch(page);
    await openDesk(page);
    const icons = page.getByRole('list', { name: 'Desktop icons' });
    await expect(icons.getByRole('button')).toHaveText([
      /^tearsheet\.txt/,
      /^book/,
      /^tape/,
      /^wire\.txt/,
      /^colophon\.txt/,
    ]);
    // Each icon has its art and a label on a solid chip.
    for (const button of await icons.getByRole('button').all()) {
      expect(await button.locator('svg rect').count()).toBeGreaterThan(3);
      expect(await box(button.locator('svg'))).toMatchObject({ width: 48, height: 48 });
      const backing = await button
        .locator('.os-desk-icon__label')
        .evaluate((element) => getComputedStyle(element).backgroundColor);
      expect(backing).toBe('rgb(15, 23, 48)');
    }
    // The column is clear of the first-screen windows.
    const column = await box(icons);
    const consoleFrame = await box(page.getByRole('dialog', { name: 'Console', exact: true }));
    expect(column.x + column.width).toBeLessThanOrEqual(consoleFrame.x);

    const listing = page.getByRole('dialog', { name: /^Listing/ });
    const cabinet = page.getByRole('dialog', { name: 'Cabinet', exact: true });

    await icons.getByRole('button', { name: /^tearsheet\.txt/ }).click();
    await expect(listing).toHaveAttribute('data-focused', 'true');
    await expect(listing.getByText(identity.headline)).toBeVisible();

    await icons.getByRole('button', { name: /^book/ }).click();
    await expect(cabinet).toHaveAttribute('data-focused', 'true');
    await expect(cabinet.getByRole('treeitem', { name: /^book\// })).toHaveAttribute('aria-expanded', 'true');
    await expect(cabinet.getByRole('treeitem', { name: /^book\// })).toHaveAttribute('aria-selected', 'true');
    await expect(page).toHaveURL(/#\/app\/files\?path=book/);

    // New windows open clear of the column, so the pointer still reaches every icon.
    for (const frame of [listing, cabinet]) {
      expect((await box(frame)).x).toBeGreaterThanOrEqual(column.x + column.width);
    }

    await icons.getByRole('button', { name: /^tape/ }).click();
    await expect(cabinet).toHaveAttribute('data-focused', 'true');
    await expect(cabinet.getByRole('treeitem', { name: /^tape\// })).toHaveAttribute('aria-expanded', 'true');
    await expect(cabinet.getByRole('treeitem', { name: /^tape\// })).toHaveAttribute('aria-selected', 'true');

    await icons.getByRole('button', { name: /^wire\.txt/ }).click();
    await expect(listing).toHaveAttribute('data-focused', 'true');
    await expect(listing.getByText(identity.email).first()).toBeVisible();

    await icons.getByRole('button', { name: /^colophon\.txt/ }).click();
    await expect(listing).toHaveAttribute('data-focused', 'true');
    await expect(page).toHaveURL(/#\/app\/viewer\?path=colophon\.txt/);
    expect(seen.errors).toEqual([]);
  });

  test('work by keyboard: one Tab stop, Up and Down move, Enter opens', async ({ page }) => {
    await openDesk(page);
    const icons = page.getByRole('list', { name: 'Desktop icons' });
    // Tab order: status bar, then the icons, then the windows.
    await page.getByRole('button', { name: 'Shortcuts' }).focus();
    await page.keyboard.press('Tab');
    await expect(icons.getByRole('button', { name: /^tearsheet\.txt/ })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(icons.getByRole('button', { name: /^wire\.txt/ })).toBeFocused();
    await page.keyboard.press('Tab');
    expect(
      await page.getByRole('dialog', { name: 'Console', exact: true }).evaluate((element) => element.contains(document.activeElement)),
    ).toBe(true);
    await page.keyboard.press('Shift+Tab');
    await expect(icons.getByRole('button', { name: /^wire\.txt/ })).toBeFocused();
    await page.keyboard.press('Enter');
    const listing = page.getByRole('dialog', { name: /^Listing/ });
    await expect(listing).toBeFocused();
    await expect(listing.getByText(identity.email).first()).toBeVisible();
  });
});

test.describe('apps', () => {
  for (const app of registry) {
    test(`${app.title} opens from the dock without a console error`, async ({ page, baseURL }) => {
      const seen = watch(page);
      await openDesk(page);
      await launch(page, app.mnemonic);

      const frame = windowOf(page, app.title);
      await expect(frame).toBeVisible();
      await expect(frame).toHaveAttribute('data-focused', 'true');
      await expect(dockTile(page, app.title)).toHaveAttribute('data-focused', 'true');
      await expect(dockTile(page, app.title)).toHaveAccessibleName(`${app.title}, ${app.mnemonic}, running`);
      // The app has loaded: its own heading is there and the loading note is gone.
      await expect(frame.getByText('Loading.', { exact: true })).toHaveCount(0);
      await expect(frame.getByRole('heading').nth(1)).toBeAttached();
      await expect(frame.locator('.os-window__body')).not.toBeEmpty();
      await expect(frame.getByRole('alert')).toHaveCount(0);
      await expectWindowsInsideDesk(page);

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

  test('the Listing opens the tear sheet file from the dock', async ({ page }) => {
    await openDesk(page);
    await launch(page, 'LST');
    const listing = page.getByRole('dialog', { name: /^Listing/ });
    await expect(listing.getByText(identity.headline)).toBeVisible();
    await expect(page).toHaveURL(/#\/app\/viewer\?path=tearsheet\.txt/);
  });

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
    await expectWindowsInsideDesk(page);
    expect(seen.errors).toEqual([]);
  });

  test('the chess and market maker windows sit side by side over the desktop', async ({ page }) => {
    const seen = watch(page);
    await openDesk(page);

    await launch(page, 'MM');
    const maker = page.getByRole('dialog', { name: 'Market Maker', exact: true });
    await maker.getByRole('button', { name: 'Snap left' }).click();
    await maker.getByRole('button', { name: 'Run toy model' }).click();
    await expect(maker.getByRole('button', { name: 'Step', exact: true })).toBeVisible();

    await launch(page, 'CHESS');
    const chess = page.getByRole('dialog', { name: 'Chess', exact: true });
    await chess.getByRole('button', { name: 'Snap right' }).click();
    await chess.getByRole('button', { name: 'Run browser demo' }).click();
    await expect(chess.getByRole('grid')).toBeVisible();
    await expect(chess.getByRole('listitem').first()).toBeVisible({ timeout: 15_000 });

    const left = await box(maker);
    const right = await box(chess);
    expect(left.x + left.width).toBeLessThanOrEqual(right.x);
    await expectWindowsInsideDesk(page);
    await expect(dockTile(page, 'Chess')).toHaveAttribute('data-focused', 'true');
    await expect(dockTile(page, 'Market Maker')).toHaveAttribute('data-running', 'true');
    await page.waitForTimeout(1500);
    await fontsReady(page);
    await snap(page, 'desk-chess-and-market-maker');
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

  test('the Book in the Tear Sheet opens a listing, and the listing opens its demo', async ({ page }) => {
    await openDesk(page);
    const sheet = page.getByRole('dialog', { name: 'Tear Sheet', exact: true });
    const book = sheet.getByRole('region', { name: 'Book' });
    await expect(book.getByRole('table', { name: 'Watchlist: projects and their headline figure' })).toBeAttached();
    await expect(book.getByRole('row')).toHaveCount(16);
    // By keyboard: Enter on a symbol opens its Listing.
    await book.getByRole('button', { name: /^CHESS/ }).focus();
    await page.keyboard.press('Enter');
    const listing = page.getByRole('dialog', { name: /^Listing/ });
    await expect(listing).toBeVisible();
    await listing.getByRole('button', { name: 'Open Chess' }).click();
    await expect(page.getByRole('dialog', { name: 'Chess', exact: true })).toHaveAttribute('data-focused', 'true');
  });
});

test.describe('console', () => {
  test('runs help and ticket, and opens an app', async ({ page }) => {
    const seen = watch(page);
    await openDesk(page);
    await launch(page, 'CLI');
    const consoleWindow = page.getByRole('dialog', { name: 'Console', exact: true });
    const input = consoleWindow.getByRole('textbox', { name: 'Console command' });
    const log = consoleWindow.getByRole('log', { name: 'Console output' });
    await expect(input).toBeFocused();
    await expect(log).toContainText('Type help for the list.');

    await input.fill('help');
    await input.press('Enter');
    await expect(log).toContainText('Commands');
    await expect(log).toContainText('quote SYM');
    await expect(log).toContainText('ticket        the desk ticket: role, results, stack, links');
    await snap(page, 'app-terminal-help');

    await input.fill('ticket');
    await input.press('Enter');
    await expect(log.locator('.terminal-ticket')).toHaveCount(2);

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

  test('tiles the open windows from the console', async ({ page }) => {
    await openDesk(page);
    await launch(page, 'CLI');
    const consoleWindow = page.getByRole('dialog', { name: 'Console', exact: true });
    const input = consoleWindow.getByRole('textbox', { name: 'Console command' });
    await input.fill('tile');
    await input.press('Enter');
    await expect(consoleWindow.getByRole('log')).toContainText('Tiled 2 windows.');
    const left = await box(consoleWindow);
    const right = await box(page.getByRole('dialog', { name: 'Tear Sheet', exact: true }));
    expect(left).toEqual({ x: 8, y: 44, width: 708, height: 776 });
    expect(right).toEqual({ x: 724, y: 44, width: 708, height: 776 });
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
    await expect(page.getByRole('main', { name: 'Desk' }).getByRole('dialog')).toHaveCount(registry.length);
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

    // Open the launcher with a chord and open the Tape from it.
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('textbox', { name: 'Command line' })).toBeFocused();
    await page.keyboard.type('TAPE');
    await page.keyboard.press('Enter');
    await expect(tape).toHaveAttribute('data-focused', 'true');
    await expect(tape).toBeFocused();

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
    await snap(page, 'desk-move-mode');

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

    // The buttons do the same by keyboard: focus "Maximise" and press it.
    await tape.getByRole('button', { name: 'Maximise' }).focus();
    await page.keyboard.press('Enter');
    await expect(tape).toHaveAttribute('data-snap', 'max');
    await expect(tape.getByRole('button', { name: 'Restore' })).toBeVisible();
    await expectWindowsInsideDesk(page);

    // Close it. Focus stays on the desk, in the next window down: the Console, which
    // passes focus on to its input.
    await page.keyboard.press('Alt+w');
    await expect(tape).toHaveCount(0);
    await expect(page.getByRole('main', { name: 'Desk' }).getByRole('dialog')).toHaveCount(2);
    const consoleWindow = page.getByRole('dialog', { name: 'Console', exact: true });
    await expect(consoleWindow).toHaveAttribute('data-focused', 'true');
    await expect(consoleWindow.getByRole('textbox', { name: 'Console command' })).toBeFocused();
    await expect(sheet).toBeVisible();
  });

  test('window buttons are 24 pixels square and the focus ring shows', async ({ page }) => {
    await openDesk(page);
    const sheet = page.getByRole('dialog', { name: 'Tear Sheet', exact: true });
    for (const name of ['Move window', 'Snap left', 'Snap right', 'Maximise', 'Close', 'Resize window']) {
      const size = await box(sheet.getByRole('button', { name }));
      expect(size.width, name).toBeGreaterThanOrEqual(24);
      expect(size.height, name).toBeGreaterThanOrEqual(24);
    }
    // Chrome from the retro addendum: square, opaque, a 2px border and a hard shadow.
    const chrome = await sheet.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        radius: style.borderTopLeftRadius,
        border: style.borderTopWidth,
        shadow: style.boxShadow,
        background: style.backgroundColor,
        title: getComputedStyle(element.querySelector('.os-window__title') as Element).fontFamily,
        bar: (element.querySelector('.os-window__bar') as HTMLElement).offsetHeight,
      };
    });
    expect(chrome.radius).toBe('0px');
    expect(chrome.border).toBe('2px');
    expect(chrome.shadow).toContain('4px 4px 0px 0px');
    expect(chrome.background).toBe('rgb(23, 33, 66)');
    expect(chrome.title).toContain('Pixelify Sans Variable');
    expect(chrome.bar).toBe(28);

    // Reach a button with the keyboard: the ring is two pixels, in the focus colour.
    await sheet.getByRole('button', { name: 'Maximise' }).focus();
    await page.keyboard.press('Tab');
    await expect(sheet.getByRole('button', { name: 'Close' })).toBeFocused();
    const ring = await page.evaluate(() => {
      const style = getComputedStyle(document.activeElement as Element);
      return `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`;
    });
    expect(ring).toBe('solid 2px rgb(255, 224, 102)');
  });

  test('Tab leaves a window and reaches the dock', async ({ page }) => {
    await openDesk(page);
    await page.getByRole('dialog', { name: 'Tear Sheet', exact: true }).focus();
    let reached = false;
    for (let presses = 0; presses < 120 && !reached; presses += 1) {
      await page.keyboard.press('Tab');
      reached = await dock(page).evaluate((element) => element.contains(document.activeElement));
    }
    expect(reached).toBe(true);
    await expect(dock(page).getByRole('button', { name: 'Launcher', exact: true })).toBeFocused();
  });

  test('the shortcut list opens and closes', async ({ page }) => {
    await openDesk(page);
    await page.getByRole('button', { name: 'Shortcuts' }).click();
    const list = page.getByRole('dialog', { name: /shortcuts/i });
    await expect(list).toBeVisible();
    await expect(list.getByText('Move window').first()).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
    await snap(page, 'desk-shortcuts');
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
    await openLauncher(page);
    await page
      .getByRole('dialog', { name: 'Launcher', exact: true })
      .getByRole('button', { name: /^PLAIN / })
      .click();
    await expect(page.locator('html')).toHaveAttribute('data-view', 'plain');

    await page.getByRole('button', { name: 'Desktop view' }).click();
    await go(page, 'plain');
    await expect(page.locator('html')).toHaveAttribute('data-view', 'plain');
  });
});

test.describe('motion', () => {
  test('reduced motion keeps the board and the wallpaper still', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openDesk(page);
    const board = page.locator('.os-board__cells');
    const first = await board.innerText();
    await expect(page.getByRole('button', { name: 'Pause board' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeVisible();
    // Longer than one step of the moving board.
    await page.waitForTimeout(4600);
    expect(await board.innerText()).toBe(first);
    // The tick readout is a moving figure, so it is left out.
    await expect(page.locator('.os-bar__tick')).toHaveCount(0);

    // Nothing on the desk animates or transitions, the wallpaper included.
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
    expect(
      await page.locator('.os-wallpaper .lit').first().evaluate((element) => getComputedStyle(element).animationName),
    ).toBe('none');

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

  test('with motion allowed only the marked wallpaper rects animate, in hard steps', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await openDesk(page);
    const report = await page.evaluate(() => {
      const rects = [...document.querySelectorAll('.os-wallpaper svg rect')];
      const animated = rects.filter((rect) => getComputedStyle(rect).animationName !== 'none');
      const marked = /\b(lit|tape|last|beacon|glint|barge)\b/;
      return {
        total: rects.length,
        animated: animated.length,
        unmarked: animated.filter((rect) => !marked.test(rect.getAttribute('class') ?? '')).length,
        eased: animated.filter((rect) => !getComputedStyle(rect).animationTimingFunction.startsWith('steps')).length,
      };
    });
    expect(report.animated).toBeGreaterThan(30);
    expect(report.animated).toBeLessThan(report.total / 4);
    expect(report.unmarked).toBe(0);
    expect(report.eased).toBe(0);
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
