/*
 * Shared helpers for the end-to-end tests.
 */
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Where review screenshots go. Set QA_DIR to keep them outside the repository.
 * Without it they land in test-results/qa, which git ignores.
 */
const QA_DIR = resolve(process.env.QA_DIR ?? join('test-results', 'qa'));

export async function snap(page: Page, name: string, fullPage = false): Promise<void> {
  mkdirSync(QA_DIR, { recursive: true });
  await page.screenshot({ path: join(QA_DIR, `${name}.png`), fullPage });
}

export interface Watch {
  /** Console errors and uncaught exceptions seen so far. */
  errors: string[];
  /** Every request the page made. */
  requests: string[];
}

/** Record console errors, uncaught exceptions and requests. Call it before page.goto. */
export function watch(page: Page): Watch {
  const seen: Watch = { errors: [], requests: [] };
  page.on('console', (message) => {
    if (message.type() === 'error') {
      seen.errors.push(message.text());
    }
  });
  page.on('pageerror', (error) => seen.errors.push(String(error)));
  page.on('request', (request) => seen.requests.push(request.url()));
  return seen;
}

/** Requests that left the site. data: and blob: addresses stay in the page. */
export function thirdParty(requests: readonly string[], baseURL: string): string[] {
  const origin = new URL(baseURL).origin;
  return requests.filter((url) => {
    if (url.startsWith('data:') || url.startsWith('blob:')) {
      return false;
    }
    return new URL(url).origin !== origin;
  });
}

/** Serious and critical axe findings, one line each. */
export async function seriousViolations(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map((violation) => {
      const where = violation.nodes.map((node) => node.target.join(' ')).join(' | ');
      return `${violation.id}: ${violation.help} (${where})`;
    });
}

/** Load the desk and wait until the first window has its content. */
export async function openDesk(page: Page, path = '/'): Promise<void> {
  await page.goto(path);
  await expect(page.locator('html')).toHaveAttribute('data-view', 'os');
  await expect(page.getByRole('dialog', { name: 'Tear Sheet', exact: true })).toBeVisible();
  await expect(
    page.getByRole('dialog', { name: 'Tear Sheet', exact: true }).getByRole('heading', { level: 3 }).first(),
  ).toBeVisible();
}

/** The dock. */
export function dock(page: Page): Locator {
  return page.getByRole('toolbar', { name: 'Dock' });
}

/** The dock tile of an app, by its title, for example "Market Maker". */
export function dockTile(page: Page, title: string): Locator {
  return dock(page).getByRole('button', { name: new RegExp(`^${title}, `) });
}

/** Open the launcher from its dock tile, if it is closed, and give its command line. */
export async function openLauncher(page: Page): Promise<Locator> {
  const launcher = page.getByRole('dialog', { name: 'Launcher', exact: true });
  if ((await launcher.count()) === 0) {
    await dock(page).getByRole('button', { name: 'Launcher', exact: true }).click();
  }
  await expect(launcher).toBeVisible();
  return launcher.getByRole('textbox', { name: 'Command line' });
}

/** Place and size of an element, in whole CSS pixels. */
export async function box(locator: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  const found = await locator.boundingBox();
  if (!found) {
    throw new Error('The element has no box.');
  }
  return {
    x: Math.round(found.x),
    y: Math.round(found.y),
    width: Math.round(found.width),
    height: Math.round(found.height),
  };
}
