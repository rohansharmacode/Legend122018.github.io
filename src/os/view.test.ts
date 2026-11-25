import { describe, expect, it } from 'vitest';
import { DESKTOP_QUERY, VIEW_KEY, chooseView, parseStoredView } from './view';

describe('parseStoredView', () => {
  it('accepts the two known values', () => {
    expect(parseStoredView('os')).toBe('os');
    expect(parseStoredView('plain')).toBe('plain');
  });

  it('rejects everything else', () => {
    expect(parseStoredView(null)).toBeNull();
    expect(parseStoredView(undefined)).toBeNull();
    expect(parseStoredView('')).toBeNull();
    expect(parseStoredView('OS')).toBeNull();
    expect(parseStoredView('desktop')).toBeNull();
  });
});

describe('chooseView', () => {
  it('gives the OS view to a desktop with no stored choice', () => {
    expect(chooseView({ stored: null, desktop: true })).toBe('os');
  });

  it('gives the plain view to a phone with no stored choice', () => {
    expect(chooseView({ stored: null, desktop: false })).toBe('plain');
  });

  it('lets a stored choice win on any device', () => {
    expect(chooseView({ stored: 'plain', desktop: true })).toBe('plain');
    expect(chooseView({ stored: 'os', desktop: false })).toBe('os');
  });
});

describe('constants', () => {
  it('uses the agreed storage key and media query', () => {
    expect(VIEW_KEY).toBe('view');
    expect(DESKTOP_QUERY).toBe('(min-width: 1024px) and (pointer: fine)');
  });
});
