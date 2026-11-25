import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { findByMnemonic, getApp, registry } from './registry';
import { createMockOs, renderApp } from './testing';
import { APP_IDS, isAppId } from './types';

describe('app registry', () => {
  it('has one entry for every app id, in the same order', () => {
    expect(registry.map((app) => app.id)).toEqual([...APP_IDS]);
  });

  it('has complete entries with unique mnemonics', () => {
    const mnemonics = new Set<string>();
    for (const app of registry) {
      expect(app.title.trim().length).toBeGreaterThan(0);
      expect(app.mnemonic).toMatch(/^[A-Z]{2,8}$/);
      expect(mnemonics.has(app.mnemonic)).toBe(false);
      mnemonics.add(app.mnemonic);
      expect(app.minSize.width).toBeLessThanOrEqual(app.defaultSize.width);
      expect(app.minSize.height).toBeLessThanOrEqual(app.defaultSize.height);
    }
  });

  it('finds apps by id and by mnemonic', () => {
    expect(getApp('chess').title).toBe('Chess');
    expect(findByMnemonic('mm')?.id).toBe('orderbook');
    expect(findByMnemonic('nothing')).toBeUndefined();
    expect(isAppId('orbit')).toBe(true);
    expect(isAppId('nothing')).toBe(false);
  });

  it('loads every app as a component that renders its title', async () => {
    for (const app of registry) {
      const module = await app.load();
      const { unmount } = renderApp(module.default);
      expect(screen.getByRole('heading', { name: app.title })).toBeInTheDocument();
      unmount();
    }
  });
});

describe('testing helpers', () => {
  it('passes a mock OsApi to the app', async () => {
    const home = await getApp('home').load();
    const os = createMockOs({ reducedMotion: true });
    const result = renderApp(home.default, { os, windowId: 'w1' });
    expect(result.os.reducedMotion).toBe(true);
    expect(result.windowId).toBe('w1');
    screen.getByRole('button', { name: 'Open Chess' }).click();
    expect(os.openApp).toHaveBeenCalledWith('chess');
  });
});
