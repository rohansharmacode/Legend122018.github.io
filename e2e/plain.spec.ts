/*
 * The plain view: the page itself. It must read without scripts, fit a phone,
 * stay light, and pass an accessibility scan.
 */
import { expect, test } from '@playwright/test';
import { competitions, experience, identity, projects } from '../src/content/site';
import { seriousViolations, snap, thirdParty, watch } from './helpers';

test.describe('plain view with JavaScript disabled', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 1280, height: 900 } });

  test('shows every content group', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: identity.name })).toBeVisible();
    await expect(page.getByText(identity.headline).first()).toBeVisible();
    for (const name of ['Competitions', 'Projects', 'Experience', 'About', 'Contact']) {
      await expect(page.getByRole('heading', { level: 2, name, exact: true })).toBeVisible();
    }
    for (const competition of competitions) {
      await expect(page.getByText(competition.name).first()).toBeVisible();
    }
    for (const project of projects) {
      await expect(page.getByText(project.name).first()).toBeVisible();
    }
    for (const role of experience) {
      await expect(page.getByText(role.organisation).first()).toBeVisible();
    }
    await expect(page.getByRole('link', { name: identity.email }).first()).toBeVisible();
    // Controls that need scripting stay out of sight.
    await expect(page.locator('#desktop-view')).toBeHidden();
    await expect(page.locator('#print-page')).toBeHidden();
    await expect(page.locator('#os-root')).toBeHidden();
  });
});

test.describe('plain view on a phone, 390x844', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('is the default, fits the screen and stays light', async ({ page, baseURL }) => {
    const seen = watch(page);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-view', 'plain');
    await expect(page.getByRole('heading', { level: 1, name: identity.name })).toBeVisible();
    await page.waitForLoadState('networkidle');

    // No sideways scroll.
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    // The page, one stylesheet, one boot script, fonts and the icon. Nothing from the desk.
    const scripts = seen.requests.filter((url) => url.endsWith('.js'));
    const styles = seen.requests.filter((url) => url.endsWith('.css'));
    expect(scripts.length).toBeLessThanOrEqual(1);
    expect(styles.length).toBeLessThanOrEqual(1);
    expect(seen.requests.filter((url) => /\/(main|client|registry)\.[\w-]+\.js$/.test(url))).toEqual([]);
    // The desk faces and the wallpaper stay behind too.
    expect(seen.requests.filter((url) => /pixelify|doto|wallpaper/i.test(url))).toEqual([]);
    expect(await page.locator('.os-wallpaper, .os-dock').count()).toBe(0);
    expect(await page.content()).not.toContain('Candle Row');
    expect(thirdParty(seen.requests, baseURL ?? '')).toEqual([]);
    expect(seen.errors).toEqual([]);

    await snap(page, 'plain-390', true);
  });

  test('has no serious or critical axe violations', async ({ page }) => {
    await page.goto('/');
    expect(await seriousViolations(page)).toEqual([]);
  });
});

test.describe('plain view on a desktop, 1280 wide', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test.beforeEach(async ({ page }) => {
    // Choose the plain view before the page loads.
    await page.addInitScript(() => window.localStorage.setItem('view', 'plain'));
  });

  test('has no serious or critical axe violations', async ({ page }) => {
    const seen = watch(page);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-view', 'plain');
    expect(await seriousViolations(page)).toEqual([]);
    expect(seen.errors).toEqual([]);
    await snap(page, 'plain-1280', true);
  });

  test('has no serious or critical axe violations in the light scheme', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    expect(await seriousViolations(page)).toEqual([]);
    await snap(page, 'plain-1280-light', true);
  });

  test('prints without the navigation and the buttons', async ({ page }) => {
    await page.goto('/');
    await page.emulateMedia({ media: 'print' });
    await expect(page.getByRole('navigation', { name: 'Sections' })).toBeHidden();
    await expect(page.locator('#desktop-view')).toBeHidden();
    await expect(page.getByRole('heading', { level: 1, name: identity.name })).toBeVisible();
  });

  test('the not-found page links back to the site', async ({ page }) => {
    const response = await page.goto('/404.html');
    expect(response?.ok()).toBe(true);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('main').getByRole('link').first()).toHaveAttribute('href', /^\//);
  });
});
