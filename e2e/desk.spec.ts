/*
 * The desk (OS view) on a 1440x900 desktop: the first screen, the top bar, the labelled dock,
 * the desktop shortcuts, every app, the Console, tiles and floating windows, the four themes,
 * toasts, windows by keyboard, history, reduced motion, and accessibility scans.
 *
 * Tests that measure windows ask for reduced motion, so the 180ms tile moves never leave a
 * window half way.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { experience, identity } from '../src/content/site';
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

/** The apps on the dock. The Reader opens only with something to show. */
const DOCK_APPS = registry.filter((app) => app.id !== 'viewer');

/** Open an app from its dock tile, by its tag. */
async function launch(page: Page, mnemonic: string): Promise<void> {
  const app = registry.find((item) => item.mnemonic === mnemonic);
  if (!app) {
    throw new Error(`No app with the tag "${mnemonic}".`);
  }
  await dockTile(page, app.title).click();
}

/** Run one line in the Menu. */
async function go(page: Page, line: string): Promise<void> {
  const input = await openLauncher(page);
  await input.fill(line);
  await input.press('Enter');
}

function summary(page: Page): Locator {
  return page.getByRole('dialog', { name: 'Summary', exact: true });
}

function windows(page: Page): Locator {
  return page.getByRole('main', { name: 'Desk' }).getByRole('dialog');
}

/** Every window frame, the tabs that are not on show included. */
function frames(page: Page): Locator {
  return page.locator('.os-window');
}

/** The page offset of the workspace: the 32px status bar. */
const BAR = 32;

/** A rectangle in workspace pixels, as page pixels. */
function onPage(x: number, y: number, width: number, height: number) {
  return { x, y: y + BAR, width, height };
}

/** Pick a theme in the Theme panel, by its visible label, and close the panel. */
async function pickTheme(page: Page, label: string): Promise<void> {
  const button = page.getByRole('banner').getByRole('button', { name: 'Theme', exact: true });
  await button.click();
  const panel = page.getByRole('dialog', { name: 'Theme', exact: true });
  await panel.getByRole('radio', { name: new RegExp(`^${label}`) }).check();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
}

/** WCAG contrast of two colours given as rgb() or #RRGGBB. */
function contrast(a: string, b: string): number {
  const channels = (colour: string): number[] => {
    // A built stylesheet may shorten #FFFFFF to #fff.
    const hex = colour.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)?.[1];
    const long = hex && hex.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex;
    const values = long
      ? [0, 2, 4].map((at) => parseInt(long.slice(at, at + 2), 16))
      : (colour.match(/\d+/g) ?? []).slice(0, 3).map(Number);
    return values.map((value) => {
      const c = value / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
  };
  const luminance = (colour: string) => {
    const [r = 0, g = 0, b = 0] = channels(colour);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

/** Every window sits inside the workspace, clear of the status bar and the dock. */
async function expectWindowsInsideDesk(page: Page): Promise<void> {
  const desk = await box(page.getByRole('main', { name: 'Desk' }));
  const bar = await box(dock(page));
  for (const dialog of await windows(page).all()) {
    const frame = await box(dialog);
    expect(frame.x).toBeGreaterThanOrEqual(desk.x);
    expect(frame.y).toBeGreaterThanOrEqual(desk.y);
    expect(frame.x + frame.width).toBeLessThanOrEqual(desk.x + desk.width);
    expect(frame.y + frame.height).toBeLessThanOrEqual(desk.y + desk.height);
    expect(frame.y + frame.height).toBeLessThanOrEqual(bar.y);
  }
}

/** True when the element is inside the visible part of the Summary body. */
async function inSummaryView(page: Page, target: Locator): Promise<boolean> {
  const body = await box(summary(page).locator('.os-window__body'));
  const item = await box(target);
  return (
    item.height > 0 &&
    item.y >= body.y &&
    item.y + item.height <= body.y + body.height + 1 &&
    item.x >= body.x &&
    item.x + item.width <= body.x + body.width + 1
  );
}

/**
 * The checks of the first screen, at any size. The bio sits under the headline, so on a
 * short screen the demo buttons may be below the edge: the dock has them too, and a
 * "More below" fade says so.
 */
async function expectFirstScreen(page: Page, demos = true): Promise<void> {
  await expect(windows(page)).toHaveCount(1);
  const sheet = summary(page);
  await expect(sheet).toHaveAttribute('data-focused', 'true');
  const targets = [
    sheet.getByRole('heading', { name: identity.name }),
    sheet.getByText(identity.headline),
    sheet.getByText(identity.shortBio),
    sheet.getByText(identity.email, { exact: true }),
    sheet.getByRole('button', { name: 'Copy address' }),
    sheet.getByRole('link', { name: 'Email' }),
  ];
  if (demos) {
    targets.push(
      sheet.getByRole('button', { name: 'Orbit sketch' }),
      sheet.getByRole('button', { name: 'Market maker demo' }),
      sheet.getByRole('button', { name: 'Chess demo' }),
    );
  }
  for (const target of targets) {
    expect(await inSummaryView(page, target)).toBe(true);
  }
  const overflows = await sheet
    .locator('.os-window__body')
    .evaluate((body) => body.scrollHeight - body.clientHeight > 8);
  await expect(sheet.locator('.os-window__more')).toHaveCount(overflows ? 1 : 0);
  const results = await sheet.getByRole('list', { name: 'Results' }).getByRole('listitem').all();
  expect(results).toHaveLength(4);
  for (const result of results) {
    expect(await inSummaryView(page, result)).toBe(true);
  }
  const rows = await sheet.locator('.home-watch tbody tr').all();
  expect(rows).toHaveLength(15);
  for (const row of rows) {
    expect(await inSummaryView(page, row)).toBe(true);
  }
  await expectWindowsInsideDesk(page);
}

test.describe('desk at load', () => {
  test('shows one window, the Summary, in two columns over the wallpaper', async ({ page, baseURL }) => {
    const seen = watch(page);
    await openDesk(page);
    await expectFirstScreen(page);
    const sheet = summary(page);
    // Section 4: 220, 16 in the workspace, so 48 on the page under the 32px bar.
    expect(await box(sheet)).toEqual({ x: 220, y: 48, width: 1000, height: 756 });
    await expect(sheet).toHaveAttribute('data-place', 'alone');
    expect((await box(page.getByRole('banner'))).height).toBe(32);
    await expect(sheet.getByText('Open more sections from the labelled dock below.')).toHaveCount(0);
    // Everything fits at 1440x900: Course, Current work and the line on keys, with no fade.
    expect(await inSummaryView(page, sheet.getByText('Current work'))).toBe(true);
    expect(await inSummaryView(page, sheet.getByText('opens the Menu.', { exact: false }))).toBe(true);
    await expect(sheet.locator('.os-window__more')).toHaveCount(0);
    // Project names are in the text colour. Lemon is for the figures and the one primary button.
    const nameColour = await sheet
      .getByRole('button', { name: 'Orbit', exact: true })
      .evaluate((element) => getComputedStyle(element).color);
    expect(nameColour).toBe('rgb(233, 237, 245)');
    await expect(sheet.locator('.home-watch thead th')).toHaveText(['Project', 'Headline', 'Code']);
    await expect(sheet.getByRole('heading', { name: 'Projects BOOK' })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Plain view' })).toHaveCount(0);
    // Projects is the right column.
    const left = await box(sheet.getByRole('heading', { name: identity.name }));
    const right = await box(sheet.getByRole('heading', { name: 'Projects BOOK' }));
    expect(right.x).toBeGreaterThan(left.x + 400);
    // The Console waits in the dock.
    await expect(page.getByRole('dialog', { name: 'Console', exact: true })).toHaveCount(0);
    // The desk does not take keyboard focus at load.
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);

    // The wallpaper is behind everything and hidden from assistive technology.
    const wallpaper = page.locator('.os-wallpaper');
    await expect(wallpaper).toHaveAttribute('aria-hidden', 'true');
    expect(await wallpaper.locator('svg rect').count()).toBeGreaterThan(300);
    expect(await box(wallpaper)).toEqual({ x: 0, y: 0, width: 1440, height: 900 });
    await expect(page.locator('#plain-root')).toBeHidden();

    await page.waitForLoadState('networkidle');
    await fontsReady(page);
    // The pixel face is in use, from this site. The dotted display face is not.
    expect(await page.evaluate(() => document.fonts.check('400 20px "Pixelify Sans Variable"'))).toBe(true);
    expect(seen.requests.some((url) => /pixelify-sans-latin-wght/.test(url))).toBe(true);
    const doto = await page.evaluate(
      () =>
        [...document.querySelectorAll('#os-root *')].filter((element) =>
          getComputedStyle(element).fontFamily.includes('Doto'),
        ).length,
    );
    expect(doto).toBe(0);
    expect(thirdParty(seen.requests, baseURL ?? '')).toEqual([]);
    expect(seen.errors).toEqual([]);
    await snap(page, 'desk-1440x900');
  });

  for (const [width, height, rect, demos] of [
    [1440, 780, { x: 220, y: 48, width: 1000, height: 636 }, true],
    [1280, 800, { x: 140, y: 48, width: 1000, height: 656 }, true],
    [1024, 768, { x: 124, y: 48, width: 884, height: 624 }, false],
  ] as const) {
    test(`shows the first screen at ${width}x${height}, and says when more is below`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openDesk(page);
      await fontsReady(page);
      await expectFirstScreen(page, demos);
      expect(await box(summary(page))).toEqual(rect);
      await expect(summary(page).locator('.os-window__more')).toHaveText('More below');
      // The fade goes once the visitor scrolls to the end.
      await summary(page)
        .locator('.os-window__body')
        .evaluate((body) => body.scrollTo(0, body.scrollHeight));
      await expect(summary(page).locator('.os-window__more')).toHaveCount(0);
      await summary(page)
        .locator('.os-window__body')
        .evaluate((body) => body.scrollTo(0, 0));
      await snap(page, `desk-${width}x${height}`);
    });
  }

  test('has no serious or critical axe violations, in all four themes', async ({ page }) => {
    await openDesk(page);
    await page.waitForLoadState('networkidle');
    expect(await seriousViolations(page)).toEqual([]);

    for (const [label, id] of [
      ['Light', 'paper'],
      ['Ledger', 'ledger'],
      ['High contrast', 'contrast'],
    ] as const) {
      await pickTheme(page, label);
      await expect(page.locator('.os-shell')).toHaveAttribute('data-theme', id);
      expect(await seriousViolations(page), label).toEqual([]);
    }
  });

  test('has no serious or critical axe violations with the Menu and Help open', async ({ page }) => {
    await openDesk(page);
    await openLauncher(page);
    expect(await seriousViolations(page)).toEqual([]);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Help', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Help', exact: true })).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test('uses the Teletext colours: lemon focused frame on cool black', async ({ page }) => {
    await openDesk(page);
    const colours = await summary(page).evaluate((element) => ({
      frame: getComputedStyle(element).borderTopColor,
      page: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(),
    }));
    expect(colours.frame).toBe('rgb(242, 236, 90)');
    expect(colours.page.toUpperCase()).toBe('#060C1C');
  });
});

test.describe('top bar', () => {
  test('holds the controls of the spec, in order, and no readouts', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await openDesk(page);
    const bar = page.getByRole('banner');
    await expect(bar.getByRole('heading', { level: 1, name: 'RS DESK' })).toBeVisible();
    await expect(bar.getByRole('button')).toHaveText([
      'Pause ticker',
      'Reset desk',
      'Theme',
      'Plain view',
      'Contact',
      'Help',
    ]);
    await expect(bar.getByText(/SESSION|TICK|SND|CRT/)).toHaveCount(0);
    await expect(bar.locator('.os-board__cell:visible')).toHaveCount(2);
    // A slim, flat bar: 32 pixels, buttons 24 pixels high with a 1px frame, square, mono 13px.
    expect((await box(bar)).height).toBe(32);
    const reset = await bar.getByRole('button', { name: 'Reset desk' }).evaluate((element) => {
      const style = getComputedStyle(element);
      return [element.getBoundingClientRect().height, style.borderTopWidth, style.borderTopLeftRadius, style.fontSize];
    });
    expect(reset).toEqual([24, '1px', '0px', '13px']);
    // The clock shows from 1280 wide.
    await expect(bar.getByText(/^\d\d:\d\d$/)).toBeVisible();
    // The ticker leaves out the four results on the Summary tiles.
    await expect(bar.getByRole('list', { name: 'Results' }).getByRole('listitem')).toHaveCount(6);
    // Contact opens the Contact window.
    await bar.getByRole('button', { name: 'Contact' }).click();
    await expect(page.getByRole('dialog', { name: 'Contact', exact: true })).toBeFocused();
  });

  test('fits at 1024x768 with the ticker paused: no overlap, no clipping', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 1024, height: 768 });
    await openDesk(page);
    await page.getByRole('button', { name: 'Pause ticker' }).click();
    await expect(page.getByRole('button', { name: 'Next result' })).toBeVisible();
    const report = await page.evaluate(() => {
      const bar = document.querySelector('.os-bar') as HTMLElement;
      const items = [...bar.querySelectorAll(':scope > *, .os-board > *')]
        .filter((element) => !element.classList.contains('visually-hidden'))
        .map((element) => element.getBoundingClientRect())
        .filter((rect) => rect.width > 0);
      let overlaps = 0;
      for (let i = 0; i < items.length; i += 1) {
        for (let j = i + 1; j < items.length; j += 1) {
          const a = items[i] as DOMRect;
          const b = items[j] as DOMRect;
          const nested = (a.left <= b.left && a.right >= b.right) || (b.left <= a.left && b.right >= a.right);
          if (!nested && a.left < b.right - 0.5 && b.left < a.right - 0.5) {
            overlaps += 1;
          }
        }
      }
      return { overlaps, clipped: bar.scrollWidth > bar.clientWidth };
    });
    expect(report).toEqual({ overlaps: 0, clipped: false });
    await expect(page.locator('.os-bar__clock')).toBeHidden();
    await expect(page.locator('.os-board__cell:visible')).toHaveCount(1);
  });

  for (const [width, clock] of [
    [1024, false],
    [1280, true],
    [1440, true],
    [1600, true],
  ] as const) {
    test(`at ${width} wide nothing in the bar moves or clips when the ticker is paused`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.setViewportSize({ width, height: 800 });
      await openDesk(page);
      await fontsReady(page);
      const bar = page.locator('.os-bar');
      // "Next result" joins the bar while the ticker is paused. Nothing else moves.
      const places = () =>
        bar.evaluate((element) =>
          [...element.querySelectorAll('button, .os-bar__clock')]
            .filter((item) => (item as HTMLElement).offsetParent !== null)
            .filter((item) => item.textContent !== 'Next result')
            .map((item) => {
              const rect = item.getBoundingClientRect();
              return [Math.round(rect.left), Math.round(rect.right)];
            }),
        );
      const clipped = () => bar.evaluate((element) => element.scrollWidth > element.clientWidth);
      const running = await places();
      expect(await clipped()).toBe(false);
      await page.getByRole('button', { name: 'Pause ticker' }).click();
      await expect(page.getByRole('button', { name: 'Play ticker' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Next result' })).toBeVisible();
      expect(await places()).toEqual(running);
      expect(await clipped()).toBe(false);
      await expect(page.locator('.os-bar__clock')).toBeVisible({ visible: clock });
      await expect(page.locator('.os-board__cell:visible')).toHaveCount(width >= 1280 ? 2 : 1);
      // The labels are never cut short.
      const cut = await bar.evaluate((element) =>
        [...element.querySelectorAll('.os-board__label')].some((label) => label.scrollWidth > label.clientWidth),
      );
      expect(cut).toBe(false);
    });
  }
});

test.describe('dock', () => {
  test('has the Menu tile and a labelled tile for each section, in groups', async ({ page }) => {
    await openDesk(page);
    const names = await dock(page)
      .getByRole('button')
      .evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')));
    expect(names).toEqual([
      'Menu',
      'Summary, running',
      'Competitions',
      'Experience',
      'Contact',
      'Market maker',
      'Chess',
      'Orbit',
      'Console',
      'Files',
    ]);
    // Every label is on show, with no hover.
    await expect(dock(page).locator('.os-dock__label')).toHaveText([
      'Menu',
      'Summary',
      'Competitions',
      'Experience',
      'Contact',
      'Market maker',
      'Chess',
      'Orbit',
      'Console',
      'Files',
    ]);
    for (const app of DOCK_APPS) {
      expect(await dockTile(page, app.title).locator('svg rect').count()).toBeGreaterThan(3);
    }
    // A 64 pixel bar 8 pixels above the bottom edge, in the centre. Tiles 60 high.
    const bar = await box(dock(page));
    expect(bar.height).toBe(64);
    expect(bar.y + bar.height).toBe(900 - 8);
    expect(Math.abs(bar.x + bar.width / 2 - 720)).toBeLessThanOrEqual(1);
    expect((await box(dockTile(page, 'Chess'))).height).toBe(60);
    expect((await box(dockTile(page, 'Chess'))).width).toBeGreaterThanOrEqual(56);
  });

  for (const width of [1024, 1280, 1440]) {
    test(`shows every word and fits at ${width} wide`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await openDesk(page);
      await fontsReady(page);
      const bar = await box(dock(page));
      expect(bar.width).toBeLessThanOrEqual(820);
      expect(bar.x).toBeGreaterThanOrEqual(0);
      const overflow = await dock(page).evaluate((element) => element.scrollWidth > element.clientWidth);
      expect(overflow).toBe(false);
      for (const label of await dock(page).locator('.os-dock__label').all()) {
        await expect(label).toBeVisible();
      }
    });
  }

  test('works by keyboard: one Tab stop, the arrows move, Enter opens', async ({ page }) => {
    await openDesk(page);
    const menu = dock(page).getByRole('button', { name: 'Menu', exact: true });
    await expect(menu).toHaveAttribute('aria-keyshortcuts', 'Control+K');
    await menu.focus();
    await page.keyboard.press('End');
    await expect(dockTile(page, 'Files')).toBeFocused();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowRight');
    await expect(dockTile(page, 'Summary')).toBeFocused();
    for (let presses = 0; presses < 5; presses += 1) {
      await page.keyboard.press('ArrowRight');
    }
    await expect(dockTile(page, 'Chess')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Chess', exact: true })).toBeFocused();
    await dockTile(page, 'Chess').focus();
    await page.keyboard.press('Tab');
    expect(await dock(page).evaluate((element) => element.contains(document.activeElement))).toBe(false);
  });

  test('the Menu opens from its tile and from Ctrl+K, filters as you type, and Esc closes it', async ({ page }) => {
    await openDesk(page);
    const menu = page.getByRole('dialog', { name: 'Menu', exact: true });
    const tile = dock(page).getByRole('button', { name: 'Menu', exact: true });
    await tile.click();
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('textbox', { name: 'Type a word' })).toBeFocused();
    const entries = menu.getByRole('navigation', { name: 'Sections' }).getByRole('button');
    await expect(entries).toHaveCount(DOCK_APPS.length + 11);
    // Every entry is on show at once, with no scrolling: the rows run down two columns.
    for (const entry of await entries.all()) {
      await expect(entry).toBeInViewport({ ratio: 1 });
      expect((await box(entry)).height).toBe(36);
    }
    expect((await box(menu)).width).toBe(480);
    // Anchored 16 pixels above the dock, in the centre.
    const frame = await box(menu);
    const bar = await box(dock(page));
    expect(bar.y - (frame.y + frame.height)).toBe(16);
    expect(Math.abs(frame.x + frame.width / 2 - 720)).toBeLessThanOrEqual(1);
    await snap(page, 'desk-menu');
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(tile).toBeFocused();

    await page.keyboard.press('Control+k');
    await page.keyboard.type('res');
    await expect(menu.getByRole('navigation', { name: 'Sections' }).getByRole('button')).toHaveText([
      'Competitions TAPE',
      'Plain view',
      'Reset desk',
    ]);
    // Section 7, item 7: typing "led" leaves "Theme: Ledger".
    await page.keyboard.press('Control+a');
    await page.keyboard.type('led');
    await expect(menu.getByRole('navigation', { name: 'Sections' }).getByRole('button')).toHaveText([
      'Theme: Ledger',
    ]);
    await page.keyboard.press('Control+a');
    await page.keyboard.type('results');
    await page.keyboard.press('Enter');
    await expect(menu).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: 'Competitions', exact: true })).toBeFocused();
  });
});

test.describe('desktop icons', () => {
  test('are shortcuts that open the window their label names', async ({ page }) => {
    const seen = watch(page);
    await openDesk(page);
    const icons = page.getByRole('list', { name: 'Desktop icons' });
    await expect(icons.getByRole('button')).toHaveText([
      'Summary, shortcut',
      'Competitions, shortcut',
      'Experience, shortcut',
      'Education, shortcut',
      'Skills, shortcut',
      'Contact, shortcut',
      'About this site, shortcut',
    ]);
    // Each icon has its art at 48 pixels and a label on a solid chip.
    for (const button of await icons.getByRole('button').all()) {
      expect(await button.locator('svg rect').count()).toBeGreaterThan(3);
      expect(await box(button.locator('svg'))).toMatchObject({ width: 48, height: 48 });
      const backing = await button
        .locator('.os-desk-icon__label')
        .evaluate((element) => getComputedStyle(element).backgroundColor);
      expect(backing).toBe('rgb(6, 12, 28)');
    }
    // The column is clear of the Summary.
    const column = await box(icons);
    expect(column.x + column.width).toBeLessThanOrEqual((await box(summary(page))).x);

    for (const name of ['Competitions', 'Experience', 'Contact']) {
      await icons.getByRole('button', { name: new RegExp(`^${name}`) }).click();
      const frame = page.getByRole('dialog', { name, exact: true });
      await expect(frame).toHaveAttribute('data-focused', 'true');
      // New windows open clear of the column, so the pointer still reaches every icon.
      expect((await box(frame)).x).toBeGreaterThanOrEqual(column.x + column.width);
    }
    await expect(page.getByRole('dialog', { name: 'Experience', exact: true })).toContainText('BAE Systems');

    await icons.getByRole('button', { name: /^About this site/ }).click();
    const reader = page.getByRole('dialog', { name: 'about-this-site.txt', exact: true });
    await expect(reader).toHaveAttribute('data-focused', 'true');
    await expect(reader).toContainText('Pixelify Sans, for the brand and headings in windows');
    await expect(page).toHaveURL(/#\/app\/viewer\?path=about-this-site\.txt/);
    expect(seen.errors).toEqual([]);
  });

  test('reach education and skills in one click, and fit at 1024x768', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await openDesk(page);
    const icons = page.getByRole('list', { name: 'Desktop icons' });
    // All seven icons sit above the dock row.
    const last = await box(icons.getByRole('button', { name: /^About this site/ }));
    expect(last.y + last.height).toBeLessThanOrEqual((await box(dock(page))).y - 8);
    await icons.getByRole('button', { name: /^Education/ }).click();
    const education = page.locator('#window-viewer');
    await expect(education).toHaveAttribute('data-focused', 'true');
    await expect(page).toHaveURL(/#\/app\/viewer\?path=record%2Feducation\.txt/);
    await expect(education).toContainText('Imperial College London');
    await icons.getByRole('button', { name: /^Skills/ }).click();
    const reader = page.locator('#window-viewer');
    await expect(reader).toHaveAttribute('data-focused', 'true');
    await expect(page).toHaveURL(/#\/app\/viewer\?path=record%2Fskills\.txt/);
  });

  test('work by keyboard: one Tab stop, Up and Down move, Enter opens', async ({ page }) => {
    await openDesk(page);
    const icons = page.getByRole('list', { name: 'Desktop icons' });
    // Tab order: status bar, then the icons, then the windows.
    await page.getByRole('button', { name: 'Help', exact: true }).focus();
    await page.keyboard.press('Tab');
    await expect(icons.getByRole('button', { name: /^Summary/ })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(icons.getByRole('button', { name: /^Experience/ })).toBeFocused();
    await page.keyboard.press('Tab');
    expect(await summary(page).evaluate((element) => element.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Shift+Tab');
    await expect(icons.getByRole('button', { name: /^Experience/ })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Experience', exact: true })).toBeFocused();
  });
});

test.describe('apps', () => {
  for (const app of DOCK_APPS) {
    test(`${app.title} opens from the dock without a console error`, async ({ page, baseURL }) => {
      const seen = watch(page);
      await openDesk(page);
      await launch(page, app.mnemonic);

      const frame = page.getByRole('dialog', { name: app.title, exact: true });
      await expect(frame).toBeVisible();
      await expect(frame).toHaveAttribute('data-focused', 'true');
      await expect(dockTile(page, app.title)).toHaveAttribute('data-focused', 'true');
      await expect(dockTile(page, app.title)).toHaveAccessibleName(`${app.title}, running`);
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
  }

  for (const app of registry) {
    test(`${app.title} opens from a deep link`, async ({ page }) => {
      const seen = watch(page);
      const args = app.id === 'viewer' ? '?sym=CHESS' : '';
      await openDesk(page, `/#/app/${app.id}${args}`);
      const name = app.id === 'viewer' ? 'Chess engine' : app.title;
      const frame = page.getByRole('dialog', { name, exact: true });
      await expect(frame).toBeVisible();
      await expect(frame).toHaveAttribute('data-focused', 'true');
      expect(seen.errors).toEqual([]);
    });
  }

  test('the market maker runs its toy model and the chess demo plays', async ({ page }) => {
    const seen = watch(page);
    await openDesk(page);

    await launch(page, 'MM');
    const maker = page.getByRole('dialog', { name: 'Market maker', exact: true });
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
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openDesk(page);
    await summary(page).getByRole('button', { name: 'Close' }).click();

    // Two windows make two columns.
    await launch(page, 'MM');
    const maker = page.getByRole('dialog', { name: 'Market maker', exact: true });
    await maker.getByRole('button', { name: 'Run toy model' }).click();
    await expect(maker.getByRole('button', { name: 'Step', exact: true })).toBeVisible();

    await launch(page, 'CHESS');
    const chess = page.getByRole('dialog', { name: 'Chess', exact: true });
    await chess.getByRole('button', { name: 'Run browser demo' }).click();
    await expect(chess.getByRole('grid')).toBeVisible();
    await expect(chess.getByRole('listitem').first()).toBeVisible({ timeout: 15_000 });

    const left = await box(maker);
    const right = await box(chess);
    expect(left).toEqual(onPage(118, 10, 651, 768));
    expect(right).toEqual(onPage(779, 10, 651, 768));
    await expectWindowsInsideDesk(page);
    await expect(dockTile(page, 'Chess')).toHaveAttribute('data-focused', 'true');
    await expect(dockTile(page, 'Market maker')).toHaveAttribute('data-running', 'true');
    await page.waitForTimeout(1500);
    await fontsReady(page);
    await snap(page, 'desk-chess-and-market-maker');
    expect(seen.errors).toEqual([]);
  });

  test('Files opens a project file on one click, with Open in view', async ({ page }) => {
    await openDesk(page);
    await launch(page, 'CAB');
    const files = page.getByRole('dialog', { name: 'Files', exact: true });
    const tree = files.getByRole('tree');
    await expect(tree).toBeVisible();
    await expect(files.getByRole('treeitem', { name: /^melr\.inst/ })).toContainText(
      'Melrose Industries equity research',
    );
    await expect(files.getByRole('treeitem', { name: /^book\// })).toContainText('Projects, 15 files');
    await tree.getByRole('treeitem', { name: /^mmsim\.inst/ }).locator('.files-row').click();
    const reader = page.getByRole('dialog', { name: 'Market-making simulator', exact: true });
    await expect(reader).toHaveAttribute('data-focused', 'true');
    await expect(reader.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
    // Back in Files, the Open button is on show at the default size.
    await launch(page, 'CAB');
    const open = files.getByRole('button', { name: 'Open', exact: true });
    expect(await open.evaluate((element) => {
      const body = element.closest('.os-window__body') as HTMLElement;
      const a = element.getBoundingClientRect();
      const b = body.getBoundingClientRect();
      return a.top >= b.top && a.bottom <= b.bottom;
    })).toBe(true);
  });

  test('Files opens the demo of a project', async ({ page }) => {
    await openDesk(page);
    await launch(page, 'CAB');
    const files = page.getByRole('dialog', { name: 'Files', exact: true });
    for (const [file, label, app] of [
      ['orbit.inst', 'Orbit sketch', 'orbit'],
      ['mmsim.inst', 'Market maker demo', 'orderbook'],
      ['chess.inst', 'Chess demo', 'chess'],
    ] as const) {
      // The file and the demo open on top, so bring Files back first.
      await launch(page, 'CAB');
      await files.getByRole('treeitem', { name: new RegExp(`^${file.replace('.', '[.]')}`) }).locator('.files-row').click();
      await launch(page, 'CAB');
      await files.getByRole('button', { name: label }).click();
      // The Reader may show a project of the same name, so find the demo window by its app.
      await expect(page.locator(`#window-${app}`)).toHaveAttribute('data-focused', 'true');
    }
  });

  test('a project name in the Summary opens the Reader, and the Reader opens its demo', async ({ page }) => {
    await openDesk(page);
    const book = summary(page).getByRole('region', { name: 'Projects BOOK' });
    await expect(book.getByRole('table', { name: '15 projects. Select a name for details.' })).toBeVisible();
    await expect(book.getByRole('row')).toHaveCount(16);
    // By keyboard: Enter on a project name opens the Reader.
    await book.getByRole('button', { name: 'Chess engine' }).focus();
    await page.keyboard.press('Enter');
    const reader = page.getByRole('dialog', { name: 'Chess engine', exact: true });
    await expect(reader).toBeVisible();
    await reader.getByRole('button', { name: 'Chess demo' }).click();
    const chess = page.getByRole('dialog', { name: 'Chess', exact: true });
    await expect(chess).toHaveAttribute('data-focused', 'true');
    await chess.getByRole('button', { name: 'Project details' }).click();
    await expect(reader).toHaveAttribute('data-focused', 'true');
  });

  test('Experience lists every role in one click from load', async ({ page }) => {
    await openDesk(page);
    await launch(page, 'SEAT');
    const frame = page.getByRole('dialog', { name: 'Experience', exact: true });
    await expect(frame.getByRole('table', { name: `${experience.length} roles, lead role first.` })).toBeVisible();
    await expect(frame.getByRole('columnheader')).toHaveText(['Role', 'Organisation', 'Dates']);
    await expect(frame.getByRole('row')).toHaveCount(experience.length + 1);
    await expect(frame).toContainText('BAE Systems');
    expect(await seriousViolations(page)).toEqual([]);
  });

  for (const [width, height, all, alone] of [
    [1440, 900, true, false],
    [1440, 900, true, true],
    [1024, 768, false, false],
  ] as const) {
    test(`Experience shows its roles ${alone ? 'alone' : 'in a tile'} at ${width}x${height}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height });
      await openDesk(page);
      if (alone) {
        await summary(page).getByRole('button', { name: 'Close' }).click();
      }
      await launch(page, 'SEAT');
      const frame = page.getByRole('dialog', { name: 'Experience', exact: true });
      await expect(frame).toHaveAttribute('data-place', alone ? 'alone' : 'tile');
      // Its content is in: the last row is there.
      await expect(frame.getByRole('cell', { name: /MBDA/ })).toBeVisible();
      await page.waitForTimeout(300);
      const body = await box(frame.locator('.os-window__body'));
      const bar = await box(dock(page));
      const outer = await box(frame);
      // As tall as the room: 10 or 16 pixels of workspace and the 8 pixel margin of the dock row.
      expect(bar.y - (outer.y + outer.height)).toBeLessThanOrEqual(24);
      const inView = async (name: string) => {
        const cell = await box(frame.getByRole('cell', { name: new RegExp(name) }));
        return cell.y + cell.height <= body.y + body.height + 1;
      };
      if (all) {
        // Both internships, the last two rows, are in view with no scrolling.
        expect(await inView('BAE Systems')).toBe(true);
        expect(await inView('MBDA')).toBe(true);
        await expect(frame.locator('.os-window__more')).toHaveCount(0);
      } else {
        // On a short screen the last row is below the edge, and the fade says so.
        expect(await inView('MBDA')).toBe(false);
        await expect(frame.locator('.os-window__more')).toHaveText('More below');
      }
      await snap(page, `app-experience-${alone ? 'alone' : 'tile'}-${width}x${height}`);
    });
  }

  test('a window with free space below grows to the height its content needs', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openDesk(page);
    await launch(page, 'SEAT');
    await launch(page, 'CHESS');
    // In the upper right tile Experience has 379 pixels and scrolls.
    const frame = page.getByRole('dialog', { name: 'Experience', exact: true });
    await expect(frame.getByRole('cell', { name: /MBDA/ })).toBeAttached();
    expect((await box(frame)).height).toBe(379);
    // Lifted out, it floats at that size, then grows into the free space below it.
    const title = await box(frame.locator('.os-window__title'));
    await page.mouse.move(title.x + title.width + 40, title.y + 8);
    await page.mouse.down();
    await page.mouse.move(title.x + title.width - 60, title.y + 8, { steps: 10 });
    await page.mouse.up();
    await expect(frame).toHaveAttribute('data-place', 'floating');
    await expect.poll(async () => (await box(frame)).height).toBeGreaterThan(379);
    await expect
      .poll(() => frame.locator('.os-window__body').evaluate((body) => body.scrollHeight - body.clientHeight))
      .toBeLessThanOrEqual(1);
    await expect(frame.locator('.os-window__more')).toHaveCount(0);
    await expectWindowsInsideDesk(page);
  });
});

test.describe('email address', () => {
  test('Copy address puts exactly the address on the clipboard', async ({ page, context, baseURL }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseURL });
    await openDesk(page);
    const button = summary(page).getByRole('button', { name: 'Copy address' });
    await button.click();
    await expect(summary(page).getByRole('button', { name: 'Copied' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(identity.email);
    await expect(summary(page).getByRole('status')).toHaveText('Address copied.');
  });
});

test.describe('console', () => {
  test('explains itself, runs help and profile, and opens a window', async ({ page }) => {
    const seen = watch(page);
    await openDesk(page);
    await launch(page, 'CLI');
    const consoleWindow = page.getByRole('dialog', { name: 'Console', exact: true });
    const input = consoleWindow.getByRole('textbox', { name: 'Console command' });
    const log = consoleWindow.getByRole('log', { name: 'Console output' });
    await expect(input).toBeFocused();
    await expect(log).toContainText('RS Desk console. You do not need it: every section is also in the dock.');
    await expect(log.locator('.terminal-ticket')).toHaveCount(0);

    await input.fill('help');
    await input.press('Enter');
    await expect(log).toContainText('Words');
    await expect(log).toContainText('reset');
    await snap(page, 'app-terminal-help');

    await input.fill('profile');
    await input.press('Enter');
    await expect(log.locator('.terminal-ticket')).toHaveCount(1);
    await expect(log.getByRole('link', { name: identity.email })).toHaveCount(0);

    await input.fill('open chess');
    await input.press('Enter');
    await expect(log).toContainText('Opened Chess.');
    await expect(page.getByRole('dialog', { name: 'Chess', exact: true })).toBeVisible();

    await consoleWindow.getByRole('textbox', { name: 'Console command' }).fill('mmsim');
    await page.keyboard.press('Enter');
    await expect(log).toContainText('Opened Market-making simulator.');
    await expect(page.getByRole('dialog', { name: 'Market-making simulator', exact: true })).toBeVisible();
    expect(seen.errors).toEqual([]);
  });

  test('works on the first natural attempt: open chess, ls, clear', async ({ page }) => {
    await openDesk(page);
    await launch(page, 'CLI');
    const consoleWindow = page.getByRole('dialog', { name: 'Console', exact: true });
    const input = consoleWindow.getByRole('textbox', { name: 'Console command' });
    const log = consoleWindow.getByRole('log', { name: 'Console output' });
    await input.fill('ls');
    await input.press('Enter');
    await expect(log).toContainText('Projects, 15 files');
    await input.fill('chss');
    await input.press('Enter');
    await expect(log).toContainText('No command "chss". Did you mean "chess"? Type help for the list.');
    await input.fill('clear');
    await input.press('Enter');
    await expect(log).toHaveText('Cleared. Type help for the list.');
  });

  test('tiles the open windows from the console', async ({ page }) => {
    await openDesk(page);
    await launch(page, 'CLI');
    const consoleWindow = page.getByRole('dialog', { name: 'Console', exact: true });
    const input = consoleWindow.getByRole('textbox', { name: 'Console command' });
    await input.fill('tile');
    await input.press('Enter');
    await expect(consoleWindow.getByRole('log')).toContainText('Tiled 2 windows.');
    await expect.poll(() => box(summary(page))).toEqual(onPage(118, 10, 651, 768));
    await expect.poll(() => box(consoleWindow)).toEqual(onPage(779, 10, 651, 768));
    // "float" lifts the window behind the Console out; "tile" puts it back.
    await input.fill('float');
    await input.press('Enter');
    await expect(consoleWindow.getByRole('log')).toContainText('Floated Summary.');
    await expect(summary(page)).toHaveAttribute('data-place', 'floating');
    await input.fill('tile');
    await input.press('Enter');
    await expect(summary(page)).toHaveAttribute('data-place', 'tile');
  });

  test('opens every dock app with open and its name', async ({ page }) => {
    const seen = watch(page);
    await openDesk(page);
    await launch(page, 'CLI');
    const consoleWindow = page.getByRole('dialog', { name: 'Console', exact: true });
    const input = consoleWindow.getByRole('textbox', { name: 'Console command' });
    const log = consoleWindow.getByRole('log', { name: 'Console output' });
    for (const app of DOCK_APPS) {
      await input.fill(`open ${app.title}`);
      await input.press('Enter');
      await expect(log).toContainText(`Opened ${app.title}.`);
      await expect(page.getByRole('dialog', { name: app.title, exact: true })).toBeVisible();
    }
    // Four tiles; from the fifth window on they share the last tile as tabs.
    await expect(frames(page)).toHaveCount(DOCK_APPS.length);
    await expect(windows(page)).toHaveCount(4);
    await expect(page.getByRole('group', { name: 'Windows in the last tile' }).getByRole('button')).toHaveCount(
      DOCK_APPS.length - 3,
    );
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

test.describe('windows', () => {
  test('focus, move, float and close a window by keyboard only', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openDesk(page);
    const sheet = summary(page);
    const tape = page.getByRole('dialog', { name: 'Competitions', exact: true });

    // Open the Menu with a chord and open Competitions from it.
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('textbox', { name: 'Type a word' })).toBeFocused();
    await page.keyboard.type('competitions');
    await page.keyboard.press('Enter');
    await expect(tape).toHaveAttribute('data-focused', 'true');
    await expect(tape).toBeFocused();
    expect(await box(tape)).toEqual(onPage(779, 10, 651, 768));

    // Cycle on to the next window and back again.
    await page.keyboard.press('Alt+Period');
    await expect(tape).toHaveAttribute('data-focused', 'false');
    await page.keyboard.press('Alt+Comma');
    await expect(tape).toHaveAttribute('data-focused', 'true');
    await expect(tape).toBeFocused();

    // Move mode: an arrow swaps the tile with its neighbour.
    await page.keyboard.press('Alt+m');
    const move = tape.getByRole('button', { name: 'Move window' });
    await expect(move).toHaveAttribute('aria-pressed', 'true');
    // The Move button shows while it has keyboard focus.
    expect((await box(move)).width).toBeGreaterThanOrEqual(24);
    await expect(tape.getByText('Moving. Arrows move')).toBeVisible();
    await page.keyboard.press('ArrowLeft');
    expect(await box(tape)).toEqual(onPage(118, 10, 651, 768));
    expect(await box(sheet)).toEqual(onPage(779, 10, 651, 768));
    await snap(page, 'desk-move-mode');
    // Shift and Up maximises, still in move mode, then Enter drops.
    await page.keyboard.press('Shift+ArrowUp');
    await expect(tape).toHaveAttribute('data-max', 'true');
    expect(await box(tape)).toEqual(onPage(10, 10, 1420, 768));
    await page.keyboard.press('Enter');
    await expect(move).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.os-live')).toHaveText('Window placed.');

    // The buttons do the same by keyboard: focus "Restore" and press it.
    await tape.getByRole('button', { name: 'Restore' }).focus();
    await page.keyboard.press('Enter');
    await expect(tape).toHaveAttribute('data-max', 'false');
    await expect(tape.getByRole('button', { name: 'Maximise' })).toBeVisible();

    // Alt+T floats it. Then arrows move it by 16 pixels.
    await page.keyboard.press('Alt+t');
    await expect(tape).toHaveAttribute('data-place', 'floating');
    const floated = await box(tape);
    await page.keyboard.press('Alt+m');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    expect((await box(tape)).x).toBe(floated.x + 32);
    await expectWindowsInsideDesk(page);

    // Close it. Focus stays on the desk, in the next window down: the Summary.
    await page.keyboard.press('Alt+w');
    await expect(tape).toHaveCount(0);
    await expect(windows(page)).toHaveCount(1);
    await expect(sheet).toHaveAttribute('data-focused', 'true');
    await expect(sheet).toBeFocused();
  });

  test('a mouse sees labelled title bar buttons, each with a tooltip at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openDesk(page);
    const sheet = summary(page);
    // Move takes no room for a mouse user. Neither does the grip on a window that is not floating.
    expect((await box(sheet.getByRole('button', { name: 'Move window' }))).width).toBeLessThanOrEqual(1);
    expect((await box(sheet.getByRole('button', { name: 'Resize window' }))).width).toBeLessThanOrEqual(1);
    for (const name of ['Maximise', 'Close']) {
      const size = await box(sheet.getByRole('button', { name }));
      expect(size.width, name).toBeGreaterThanOrEqual(24);
      expect(size.height, name).toBeGreaterThanOrEqual(24);
    }
    const close = sheet.getByRole('button', { name: 'Close' });
    const tip = close.locator('xpath=following-sibling::span[contains(@class, "os-tip__text")]');
    await expect(tip).toBeHidden();
    await close.hover();
    await expect(tip).toBeVisible();
    await expect(tip).toHaveText('Close (Alt+W)');
    await expect(close).toHaveAttribute('aria-keyshortcuts', 'Alt+W');
    // The pointer can move onto the tip and it stays.
    const tipBox = await box(tip);
    await page.mouse.move(tipBox.x + tipBox.width / 2, tipBox.y + tipBox.height / 2);
    await expect(tip).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tip).toBeHidden();

    // Chrome: square, opaque and flat. A 2px frame, no shadow, the title in the mono at 14px bold.
    const chrome = (frame: Locator) =>
      frame.evaluate((element) => {
        const style = getComputedStyle(element);
        const title = getComputedStyle(element.querySelector('.os-window__title') as Element);
        const bar = element.querySelector('.os-window__bar') as HTMLElement;
        return {
          radius: style.borderTopLeftRadius,
          border: style.borderTopWidth,
          frame: style.borderTopColor,
          shadow: style.boxShadow,
          background: style.backgroundColor,
          title: title.fontFamily,
          size: title.fontSize,
          weight: title.fontWeight,
          colour: title.color,
          transform: title.textTransform,
          bar: bar.offsetHeight,
          rule: getComputedStyle(bar).borderBottomWidth,
          barShadow: getComputedStyle(bar).boxShadow,
        };
      });
    const flat = await chrome(sheet);
    expect(flat).toMatchObject({
      radius: '0px',
      border: '2px',
      frame: 'rgb(242, 236, 90)',
      shadow: 'none',
      background: 'rgb(20, 26, 38)',
      size: '14px',
      weight: '700',
      colour: 'rgb(233, 237, 245)',
      transform: 'none',
      bar: 28,
      rule: '1px',
      barShadow: 'none',
    });
    expect(flat.title).toContain('Atkinson Hyperlegible Mono');

    // A tile has Float window, Move to first place, Maximise and Close. An unfocused title is muted.
    await launch(page, 'MAIL');
    const contact = page.getByRole('dialog', { name: 'Contact', exact: true });
    for (const name of ['Float window', 'Move to first place', 'Maximise', 'Close']) {
      expect((await box(contact.getByRole('button', { name }))).width, name).toBeGreaterThanOrEqual(24);
    }
    expect(await chrome(sheet)).toMatchObject({ frame: 'rgb(113, 125, 151)', colour: 'rgb(174, 183, 203)' });
    // Only a floating window casts the hard shadow and shows the grip.
    await contact.getByRole('button', { name: 'Float window' }).click();
    expect((await chrome(contact)).shadow).toContain('4px 4px 0px 0px');
    expect((await box(contact.getByRole('button', { name: 'Resize window' }))).width).toBe(24);
    await expect(contact.getByRole('button', { name: 'Tile window' })).toBeVisible();

    // Reach a button with the keyboard: the ring is two pixels, in the focus colour.
    await sheet.getByRole('button', { name: 'Maximise' }).focus();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    const ring = await page.evaluate(() => {
      const style = getComputedStyle(document.activeElement as Element);
      return `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`;
    });
    expect(ring).toBe('solid 2px rgb(255, 126, 240)');
  });

  test('a closed window comes back at the same rectangle', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openDesk(page);
    await launch(page, 'MAIL');
    const contact = page.getByRole('dialog', { name: 'Contact', exact: true });
    const bar = contact.locator('.os-window__bar');
    const start = await box(bar);
    await page.mouse.move(start.x + 80, start.y + 10);
    await page.mouse.down();
    await page.mouse.move(start.x + 150, start.y + 70, { steps: 5 });
    await page.mouse.up();
    // The drag lifted the tile out: it floats where it was dropped.
    await expect(contact).toHaveAttribute('data-place', 'floating');
    const before = await box(contact);
    await contact.getByRole('button', { name: 'Close' }).click();
    await expect(contact).toHaveCount(0);
    await launch(page, 'CHESS');
    await launch(page, 'MAIL');
    await expect.poll(() => box(contact)).toEqual(before);
  });

  test('Reset desk leaves one window, the Summary at its start', async ({ page }) => {
    await openDesk(page);
    for (const tag of ['TAPE', 'SEAT', 'MAIL', 'MM', 'CHESS', 'ORB']) {
      await launch(page, tag);
    }
    await expect(frames(page)).toHaveCount(7);
    await page.getByRole('banner').getByRole('button', { name: 'Reset desk' }).click();
    await expect(frames(page)).toHaveCount(1);
    await expect(summary(page)).toBeFocused();
    await expect.poll(() => box(summary(page))).toEqual({ x: 220, y: 48, width: 1000, height: 756 });
    await expect(page.locator('.os-live')).toHaveText('Desk reset. The Summary is open.');
    // One toast says the same.
    await expect(page.locator('.os-toast')).toHaveCount(1);
    await expect(page.locator('.os-toast')).toContainText('Desk reset. The Summary is open.');

    // The empty desk offers the same.
    await summary(page).getByRole('button', { name: 'Close' }).click();
    await expect(
      page.getByText('No open windows. Open a section from the dock below, or reset the desk.'),
    ).toBeVisible();
    await page.getByRole('main', { name: 'Desk' }).getByRole('button', { name: 'Reset desk' }).click();
    await expect(windows(page)).toHaveCount(1);
  });

  test('a reload keeps the windows, and a new visit starts clean', async ({ page, context }) => {
    await openDesk(page);
    await launch(page, 'CHESS');
    await page.reload();
    await expect(page.getByRole('dialog', { name: 'Chess', exact: true })).toBeVisible();
    await expect(windows(page)).toHaveCount(2);

    const fresh = await context.newPage();
    await openDesk(fresh, '/');
    await expect(windows(fresh)).toHaveCount(1);
    await fresh.close();
  });

  test('"Skip to dock" is the first Tab stop and lands on the dock', async ({ page }) => {
    await openDesk(page);
    await page.keyboard.press('Tab');
    const skip = page.getByRole('button', { name: 'Skip to dock' });
    await expect(skip).toBeFocused();
    expect((await box(skip)).width).toBeGreaterThan(24);
    await page.keyboard.press('Enter');
    await expect(dock(page).getByRole('button', { name: 'Menu', exact: true })).toBeFocused();
    // Out of sight again once focus moves on.
    expect((await box(skip)).width).toBeLessThanOrEqual(1);
  });

  test('"?" opens Help, but types in a field', async ({ page }) => {
    await openDesk(page);
    const input = await openLauncher(page);
    await input.press('Shift+Slash');
    await expect(input).toHaveValue('?');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Shift+Slash');
    await expect(page.getByRole('dialog', { name: 'Help', exact: true })).toBeFocused();
  });

  test('Tab leaves a window and reaches the dock', async ({ page }) => {
    await openDesk(page);
    await summary(page).focus();
    let reached = false;
    for (let presses = 0; presses < 120 && !reached; presses += 1) {
      await page.keyboard.press('Tab');
      reached = await dock(page).evaluate((element) => element.contains(document.activeElement));
    }
    expect(reached).toBe(true);
    await expect(dock(page).getByRole('button', { name: 'Menu', exact: true })).toBeFocused();
  });

  test('Help starts in plain words, then the keys, and closes', async ({ page }) => {
    await openDesk(page);
    await page.getByRole('button', { name: 'Help', exact: true }).click();
    const help = page.getByRole('dialog', { name: 'Help', exact: true });
    await expect(help).toBeVisible();
    await expect(help.getByRole('heading').nth(1)).toHaveText('How this desk works');
    await expect(help.getByRole('heading').nth(2)).toHaveText('Words on this desk');
    await expect(help.getByText(/TS Summary, TAPE Competitions/)).toBeVisible();
    await expect(help.getByText('Move window').first()).toBeVisible();
    await expect(
      help.getByText(
        'Two to four windows share the screen in even tiles. Drag a title bar to lift a window out; Tile window puts it back. The buttons on the right also fill the screen or close the window.',
      ),
    ).toBeVisible();
    await expect(help.getByRole('rowheader', { name: 'Float or tile window' })).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
    await snap(page, 'desk-help');
    await help.getByRole('button', { name: 'Close help' }).click();
    await expect(help).toHaveCount(0);
  });
});

test.describe('views and history', () => {
  test('switch both ways without a reload', async ({ page }) => {
    await openDesk(page);
    await page.getByRole('button', { name: 'Plain view', exact: true }).first().click();
    await expect(page.locator('html')).toHaveAttribute('data-view', 'plain');
    await expect(page).toHaveURL(/\/\?view=plain$/);
    await expect(page.getByRole('heading', { level: 1, name: identity.name })).toBeVisible();
    await expect(page.locator('#os-root')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Desktop view' })).toBeFocused();

    await page.getByRole('button', { name: 'Desktop view' }).click();
    await expect(summary(page)).toBeVisible();
    await expect(page.locator('#plain-root')).toBeHidden();
    await expect(page).toHaveURL(/\/#\/app\/home$/);

    // The same switch by keyboard, from both sides.
    await page.keyboard.press('Alt+p');
    await expect(page.locator('html')).toHaveAttribute('data-view', 'plain');
    await page.keyboard.press('Alt+p');
    await expect(page.locator('html')).toHaveAttribute('data-view', 'os');
    await expect(summary(page)).toBeVisible();
  });

  test('Back from the plain view returns to the desk with the same windows and game', async ({ page }) => {
    await page.goto('about:blank');
    await openDesk(page);
    await launch(page, 'CHESS');
    const chess = page.getByRole('dialog', { name: 'Chess', exact: true });
    await chess.getByRole('button', { name: 'Run browser demo' }).click();
    await expect(chess.getByRole('listitem').first()).toBeVisible({ timeout: 15_000 });
    const moves = await chess.getByRole('listitem').count();

    await page.getByRole('banner').getByRole('button', { name: 'Plain view' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-view', 'plain');
    await page.goBack();
    await expect(page.locator('html')).toHaveAttribute('data-view', 'os');
    await expect(chess).toBeVisible();
    await expect(windows(page)).toHaveCount(2);
    // The same game: the move list is still there, not a new poster.
    expect(await chess.getByRole('listitem').count()).toBeGreaterThanOrEqual(moves);
    await expect(chess.getByRole('button', { name: 'Run browser demo' })).toHaveCount(0);
  });

  test('Back steps through the windows opened, bringing each previous one forward', async ({ page }) => {
    await page.goto('about:blank');
    await openDesk(page);
    await launch(page, 'TAPE');
    await launch(page, 'SEAT');
    const tape = page.getByRole('dialog', { name: 'Competitions', exact: true });
    const seat = page.getByRole('dialog', { name: 'Experience', exact: true });
    await expect(seat).toHaveAttribute('data-focused', 'true');
    await page.goBack();
    await expect(page).toHaveURL(/#\/app\/results$/);
    await expect(tape).toHaveAttribute('data-focused', 'true');
    await page.goBack();
    await expect(page).toHaveURL(/#\/app\/home$/);
    await expect(summary(page)).toHaveAttribute('data-focused', 'true');
    await page.goForward();
    await expect(tape).toHaveAttribute('data-focused', 'true');
  });

  test('Back after opening a window brings the last one forward and stays on the site', async ({ page }) => {
    await page.goto('about:blank');
    await openDesk(page);
    await launch(page, 'CHESS');
    await expect(page).toHaveURL(/#\/app\/chess$/);
    await page.goBack();
    await expect(page).toHaveURL(/#\/app\/home$/);
    await expect(summary(page)).toHaveAttribute('data-focused', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-view', 'os');
  });

  test('/?view=plain opens the plain view in a fresh profile, and is not stored', async ({ page }) => {
    await page.goto('/?view=plain');
    await expect(page.locator('html')).toHaveAttribute('data-view', 'plain');
    expect(await page.evaluate(() => window.localStorage.getItem('view'))).toBeNull();
  });

  test('a deep link opens the desk, even when the plain view is stored', async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem('view', 'plain'));
    await page.goto('/#/app/chess');
    await expect(page.locator('html')).toHaveAttribute('data-view', 'os');
    await expect(page.getByRole('dialog', { name: 'Chess', exact: true })).toHaveAttribute('data-focused', 'true');
    expect(await page.evaluate(() => window.localStorage.getItem('view'))).toBe('plain');
  });

  test('the plain word and the Menu entry open the plain view', async ({ page }) => {
    await openDesk(page);
    await openLauncher(page);
    await page
      .getByRole('dialog', { name: 'Menu', exact: true })
      .getByRole('button', { name: /^Plain view/ })
      .click();
    await expect(page.locator('html')).toHaveAttribute('data-view', 'plain');

    await page.getByRole('button', { name: 'Desktop view' }).click();
    await go(page, 'plain');
    await expect(page.locator('html')).toHaveAttribute('data-view', 'plain');
  });
});

test.describe('tiles, themes and toasts (Omarchy addendum)', () => {
  test.use({ reducedMotion: 'reduce' });

  test('two, three and four windows tile with even 10 pixel gaps, as in section 4', async ({ page }) => {
    await openDesk(page);
    await launch(page, 'SEAT');
    expect(await box(summary(page))).toEqual(onPage(118, 10, 651, 768));
    expect(await box(page.locator('#window-experience'))).toEqual(onPage(779, 10, 651, 768));
    await expect(page.locator('#window-experience')).toContainText('MBDA');
    await fontsReady(page);
    await snap(page, 'tiles-2-1440x900');

    await launch(page, 'CHESS');
    expect(await box(summary(page))).toEqual(onPage(118, 10, 651, 768));
    expect(await box(page.locator('#window-experience'))).toEqual(onPage(779, 10, 651, 379));
    expect(await box(page.locator('#window-chess'))).toEqual(onPage(779, 399, 651, 379));
    await expect(page.locator('#window-chess').getByRole('button', { name: 'Run browser demo' })).toBeVisible();
    await snap(page, 'tiles-3-1440x900');

    await launch(page, 'TAPE');
    await expect(page.locator('#window-results').getByRole('table').first()).toBeVisible();
    const tiles = [
      onPage(118, 10, 651, 379),
      onPage(779, 10, 651, 379),
      onPage(118, 399, 651, 379),
      onPage(779, 399, 651, 379),
    ];
    for (const [index, id] of ['home', 'experience', 'chess', 'results'].entries()) {
      expect(await box(page.locator(`#window-${id}`)), id).toEqual(tiles[index]);
    }
    // Windows never overlap, and the focused one has the lemon frame.
    await expect(page.locator('#window-results')).toHaveAttribute('data-focused', 'true');
    await expectWindowsInsideDesk(page);
    await snap(page, 'tiles-4-1440x900');

    // A reopened Summary lands on the same pixels.
    await summary(page).getByRole('button', { name: 'Close' }).click();
    await launch(page, 'TS');
    expect(await box(summary(page))).toEqual(tiles[0]);
  });

  test('nine windows give four tiles and six tabs, and hidden tabs stay mounted', async ({ page }) => {
    await openDesk(page);
    for (const tag of ['CLI', 'CAB', 'TAPE', 'SEAT', 'MM', 'CHESS', 'ORB']) {
      await launch(page, tag);
    }
    await go(page, 'mmsim');
    await expect(frames(page)).toHaveCount(9);
    const strip = page.getByRole('group', { name: 'Windows in the last tile' });
    await expect(strip.getByRole('button')).toHaveCount(6);
    expect(await box(strip)).toEqual(onPage(779, 399, 651, 28));
    await expect(strip.getByRole('button', { pressed: true })).toHaveText('Market-making simulator');
    await expect(windows(page)).toHaveCount(4);
    // A hidden tab keeps its state: the chess window is still in the page, hidden and inert.
    await expect(page.locator('#window-chess')).toHaveAttribute('inert', '');
    await strip.getByRole('button', { name: 'Chess' }).click();
    await expect(page.getByRole('dialog', { name: 'Chess', exact: true })).toHaveAttribute('data-focused', 'true');
    expect(await box(page.locator('#window-chess'))).toEqual(onPage(779, 427, 651, 351));
    await snap(page, 'tiles-9-1440x900');
  });

  test('dragging Chess 100 pixels floats it and leaves two columns; Tile window puts it back', async ({ page }) => {
    await openDesk(page);
    await launch(page, 'SEAT');
    await launch(page, 'CHESS');
    const chess = page.getByRole('dialog', { name: 'Chess', exact: true });
    const bar = await box(chess.locator('.os-window__title'));
    await page.mouse.move(bar.x + bar.width + 40, bar.y + 8);
    await page.mouse.down();
    await page.mouse.move(bar.x + bar.width - 60, bar.y + 8, { steps: 10 });
    await page.mouse.up();
    await expect(chess).toHaveAttribute('data-place', 'floating');
    expect(await box(summary(page))).toEqual(onPage(118, 10, 651, 768));
    expect(await box(page.locator('#window-experience'))).toEqual(onPage(779, 10, 651, 768));
    // The first float of the session says how to put it back.
    await expect(page.locator('.os-toast')).toContainText('Chess floats. Tile window puts it back.');
    await snap(page, 'tiles-float-1440x900');
    await chess.getByRole('button', { name: 'Tile window' }).click();
    expect(await box(chess)).toEqual(onPage(779, 399, 651, 379));
    expect(await box(page.locator('#window-experience'))).toEqual(onPage(779, 10, 651, 379));
    // Every step has a button too (WCAG 2.5.7): Float window lifts it out again.
    await chess.getByRole('button', { name: 'Float window' }).click();
    await expect(chess).toHaveAttribute('data-place', 'floating');
  });

  test('the Theme panel restyles everything in two clicks, and a reload keeps it', async ({ page }) => {
    await openDesk(page);
    await launch(page, 'CHESS');
    const button = page.getByRole('banner').getByRole('button', { name: 'Theme', exact: true });
    await button.click();
    const panel = page.getByRole('dialog', { name: 'Theme', exact: true });
    await expect(panel.getByRole('group', { name: 'Theme' })).toBeVisible();
    expect((await box(panel)).width).toBe(300);
    await expect(panel.getByRole('radio')).toHaveCount(4);
    await expect(panel).toContainText('Lemon on blue-black. The default.');
    await expect(panel).toContainText('Ink on cool white.');
    await expect(panel).toContainText('Navy ink on green ledger paper.');
    await expect(panel).toContainText('White on black, yellow frames.');
    await panel.getByRole('radio', { name: /^Ledger/ }).check();
    const shell = page.locator('.os-shell');
    await expect(shell).toHaveAttribute('data-theme', 'ledger');
    const colours = await page.evaluate(() => {
      const read = (selector: string, property: string) =>
        getComputedStyle(document.querySelector(selector) as Element).getPropertyValue(property);
      return {
        bar: read('.os-bar', 'background-color'),
        window: read('#window-home', 'background-color'),
        dock: read('.os-dock', 'background-color'),
        frame: read('#window-chess', 'border-top-color'),
      };
    });
    expect(colours).toEqual({
      bar: 'rgb(226, 240, 226)',
      window: 'rgb(213, 232, 212)',
      dock: 'rgb(226, 240, 226)',
      frame: 'rgb(12, 34, 54)',
    });
    await expect(page.locator('.os-toast')).toContainText('Theme: Ledger.');
    await page.reload();
    await expect(page.locator('.os-shell')).toHaveAttribute('data-theme', 'ledger');
    expect(await page.evaluate(() => window.localStorage.getItem('os-theme'))).toBe('ledger');
  });

  test('every theme passes its contrast pairs and axe, at 1440x900', async ({ page }) => {
    await openDesk(page);
    await launch(page, 'CHESS');
    for (const [label, id] of [
      ['Dark', 'desk'],
      ['Light', 'paper'],
      ['Ledger', 'ledger'],
      ['High contrast', 'contrast'],
    ] as const) {
      await pickTheme(page, label);
      await expect(page.locator('.os-shell')).toHaveAttribute('data-theme', id);
      const tokens = await page.locator('.os-shell').evaluate((element) => {
        const style = getComputedStyle(element);
        const names = ['bg', 'surface', 'surface-2', 'border', 'text', 'muted', 'accent', 'accent-2', 'up', 'down', 'focus', 'on-accent', 'frame-focus'];
        return Object.fromEntries(names.map((name) => [name, style.getPropertyValue(`--${name}`).trim()]));
      });
      const frame = await page.locator('#window-chess').evaluate((element) => getComputedStyle(element).borderTopColor);
      const fails: string[] = [];
      for (const fg of ['text', 'muted', 'accent', 'accent-2', 'up', 'down']) {
        for (const bg of ['bg', 'surface', 'surface-2']) {
          const ratio = contrast(tokens[fg] as string, tokens[bg] as string);
          if (ratio < 4.5) fails.push(`${fg} on ${bg} ${ratio.toFixed(2)}`);
        }
      }
      for (const fg of ['border', 'focus']) {
        for (const bg of ['bg', 'surface']) {
          const ratio = contrast(tokens[fg] as string, tokens[bg] as string);
          if (ratio < 3) fails.push(`${fg} on ${bg} ${ratio.toFixed(2)}`);
        }
      }
      if (contrast(tokens['on-accent'] as string, tokens.accent as string) < 4.5) fails.push('on-accent');
      // The focused frame stands out from an unfocused one by 3:1 or more.
      if (contrast(frame, tokens.border as string) < 3) fails.push(`frame ${frame}`);
      expect(fails, label).toEqual([]);
      expect(await seriousViolations(page), label).toEqual([]);
      // The toast of the pick is covered by its own test. Clear it for the picture.
      while ((await page.locator('.os-toast').count()) > 0) {
        await page.locator('.os-toast').first().getByRole('button', { name: 'Dismiss' }).click();
      }
      await expect(page.locator('.os-toast')).toHaveCount(0);
      await fontsReady(page);
      await snap(page, `theme-${id}-1440x900`);
    }
  });

  test('the Theme panel fits at 1024x768 and overlaps nothing in the bar', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await openDesk(page);
    const button = page.getByRole('banner').getByRole('button', { name: 'Theme', exact: true });
    await button.click();
    const panel = page.getByRole('dialog', { name: 'Theme', exact: true });
    const frame = await box(panel);
    const bar = await box(page.getByRole('banner'));
    expect(frame.y).toBeGreaterThanOrEqual(bar.y + bar.height);
    expect(frame.x).toBeGreaterThanOrEqual(0);
    expect(frame.x + frame.width).toBeLessThanOrEqual(1024);
    expect(frame.y + frame.height).toBeLessThanOrEqual((await box(dock(page))).y);
    await expect(panel.getByRole('radio', { name: /^Dark/ })).toBeFocused();
    await snap(page, 'theme-panel-1024x768');
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(button).toBeFocused();
  });

  test('Reset desk shows one toast, which covers no title bar button at 1024x768', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await openDesk(page);
    for (const tag of ['SEAT', 'CHESS', 'TAPE']) {
      await launch(page, tag);
    }
    await go(page, 'ledger');
    await go(page, 'dark');
    const toasts = page.locator('.os-toast');
    await expect(toasts).toHaveCount(2);
    const buttons = await page.locator('.os-window__actions button:visible').all();
    for (const toast of await toasts.all()) {
      const card = await box(toast);
      for (const button of buttons) {
        const target = await box(button);
        const overlap =
          card.x < target.x + target.width && target.x < card.x + card.width &&
          card.y < target.y + target.height && target.y < card.y + card.height;
        expect(overlap).toBe(false);
      }
    }
    await page.getByRole('banner').getByRole('button', { name: 'Reset desk' }).click();
    await expect(toasts.last()).toContainText('Desk reset. The Summary is open.');
    await snap(page, 'toast-1024x768');
    await expect(toasts).toHaveCount(3);
    await toasts.last().getByRole('button', { name: 'Dismiss' }).click();
    await expect(toasts).toHaveCount(2);
    // The others leave after 5 seconds once the pointer is away.
    await page.mouse.move(400, 300);
    await expect(toasts).toHaveCount(0, { timeout: 7000 });
  });
});

test.describe('motion', () => {
  test('reduced motion keeps the ticker and the wallpaper still', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openDesk(page);
    const board = page.locator('.os-board__cells');
    const first = await board.innerText();
    await expect(page.getByRole('button', { name: 'Pause ticker' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Next result' })).toBeVisible();
    // Longer than one step of the moving ticker.
    await page.waitForTimeout(4600);
    expect(await board.innerText()).toBe(first);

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

    // The button steps the ticker by hand.
    await page.getByRole('button', { name: 'Next result' }).click();
    expect(await board.innerText()).not.toBe(first);
  });

  test('with motion allowed the ticker steps and can be paused', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await openDesk(page);
    const board = page.locator('.os-board__cells');
    const first = await board.innerText();
    await expect(page.getByRole('button', { name: 'Pause ticker' })).toBeVisible();
    await expect.poll(() => board.innerText(), { timeout: 9000 }).not.toBe(first);
    await page.getByRole('button', { name: 'Pause ticker' }).click();
    await expect(page.getByRole('button', { name: 'Play ticker' })).toBeVisible();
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
    const maker = page.getByRole('dialog', { name: 'Market maker', exact: true });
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

    // Each demo on top and maximised, in the light theme too.
    await pickTheme(page, 'Light');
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
