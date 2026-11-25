/*
 * Smoke tests against the built site.
 * They cover the three promises of the scaffold: the page reads without scripts,
 * the OS view mounts on a desktop, and the plain view has no serious accessibility faults.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { identity } from '../src/content/site';

test.describe('plain view with JavaScript disabled', () => {
  test.use({ javaScriptEnabled: false });

  test('shows the name and the content', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: identity.name })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Projects' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Contact' })).toBeVisible();
    await expect(page.getByRole('link', { name: identity.email }).first()).toBeVisible();
    // The switch needs scripting, so it stays hidden here.
    await expect(page.locator('#desktop-view')).toBeHidden();
    await expect(page.locator('#os-root')).toBeHidden();
    // The page stylesheet is linked in the HTML, so the tokens are set without scripts.
    const background = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(),
    );
    expect(background).not.toBe('');
  });
});

test.describe('OS view on a 1440x900 desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('mounts the shell and opens the Tear Sheet window', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-view', 'os');
    await expect(page.getByRole('dialog', { name: 'Tear Sheet', exact: true })).toBeVisible();
    await expect(page.locator('#plain-root')).toBeHidden();
    // The OS stylesheets load with the OS bundle. A fixed shell proves they arrived.
    await expect(page.locator('.os-shell')).toHaveCSS('position', 'fixed');
  });

  test('opens the app named in a deep link', async ({ page }) => {
    await page.goto('/#/app/chess');
    await expect(page.getByRole('dialog', { name: 'Chess', exact: true })).toBeVisible();
  });

  test('switches to the plain view and back without a reload', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Plain view', exact: true }).first().click();
    await expect(page.locator('html')).toHaveAttribute('data-view', 'plain');
    await expect(page.getByRole('heading', { level: 1, name: identity.name })).toBeVisible();
    await expect(page.locator('#os-root')).toBeHidden();

    // The choice is stored, so a reload stays on the plain view.
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-view', 'plain');

    await page.getByRole('button', { name: 'Desktop view' }).click();
    await expect(page.getByRole('dialog', { name: 'Tear Sheet', exact: true })).toBeVisible();
  });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('gets the plain view, with no way into the desk', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-view', 'plain');
    await expect(page.getByRole('heading', { level: 1, name: identity.name })).toBeVisible();
    // The desk needs a wide screen and a fine pointer, so the switch is not offered here.
    await expect(page.locator('#desktop-view')).toBeHidden();
    await expect(page.locator('#os-root')).toBeHidden();
  });
});

test.describe('plain view chosen on a desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('downloads the OS bundle only when the visitor asks for the desk', async ({ page }) => {
    const scripts: string[] = [];
    const styles: string[] = [];
    page.on('request', (request) => {
      if (request.resourceType() === 'script') {
        scripts.push(request.url());
      }
      if (request.resourceType() === 'stylesheet') {
        styles.push(request.url());
      }
    });
    await page.addInitScript(() => {
      if (window.localStorage.getItem('view') === null) {
        window.localStorage.setItem('view', 'plain');
      }
    });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-view', 'plain');
    await expect(page.getByRole('button', { name: 'Desktop view' })).toBeVisible();
    await page.waitForLoadState('networkidle');
    // One boot script and one page stylesheet. Nothing from the OS yet.
    const plainScripts = scripts.length;
    const plainStyles = styles.length;

    // Asking for the desktop view is what loads the OS bundle.
    await page.getByRole('button', { name: 'Desktop view' }).click();
    await expect(page.getByRole('dialog', { name: 'Tear Sheet', exact: true })).toBeVisible();
    expect(plainScripts).toBeLessThanOrEqual(1);
    expect(plainStyles).toBeLessThanOrEqual(1);
    expect(scripts.length).toBeGreaterThan(plainScripts);
    expect(styles.length).toBeGreaterThan(plainStyles);
  });
});

test.describe('accessibility of the plain view', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('has no serious or critical axe violations', async ({ page }) => {
    // Choose the plain view before the page loads.
    await page.addInitScript(() => window.localStorage.setItem('view', 'plain'));
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-view', 'plain');
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter(
      (violation) => violation.impact === 'serious' || violation.impact === 'critical',
    );
    expect(serious.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([]);
  });
});
