import { describe, expect, it } from 'vitest';
import { getApp } from '../registry';
import { ABOUT_PATH, findNode } from '../shared/deskTree';
import { APP_IDS } from '../types';
import { SHORTCUTS } from './DesktopIcons';
import { dockLabel } from './Dock';
import { DOCK_GROUPS } from './dockOrder';
import { rovingIndex } from './roving';

describe('dock groups', () => {
  it('hold every app but the Reader once, in the order of the spec', () => {
    const ids = DOCK_GROUPS.flat();
    expect([...ids].sort()).toEqual(APP_IDS.filter((id) => id !== 'viewer').sort());
    expect(new Set(ids).size).toBe(ids.length);
    expect(DOCK_GROUPS.map((group) => group.map((id) => getApp(id).title))).toEqual([
      ['Summary', 'Competitions', 'Experience', 'Contact'],
      ['Market maker', 'Chess', 'Orbit'],
      ['Console', 'Files'],
    ]);
  });
});

describe('dockLabel', () => {
  it('is the visible name, then whether the app is running, with no tag', () => {
    expect(dockLabel('Summary', false)).toBe('Summary');
    expect(dockLabel('Summary', true)).toBe('Summary, running');
  });
});

describe('desktop icons', () => {
  it('are shortcuts with the plain names, top to bottom', () => {
    expect(SHORTCUTS.map((shortcut) => shortcut.name)).toEqual([
      'Summary',
      'Competitions',
      'Experience',
      'Contact',
      'About this site',
    ]);
  });

  it('open the window the label names, and only About this site opens the Reader', () => {
    for (const shortcut of SHORTCUTS.slice(0, 4)) {
      expect(getApp(shortcut.appId).title).toBe(shortcut.name);
      expect(shortcut.args).toBeUndefined();
    }
    const about = SHORTCUTS[4];
    expect(about?.appId).toBe('viewer');
    expect(about?.args).toEqual({ path: ABOUT_PATH });
    expect(findNode(ABOUT_PATH)?.kind).toBe('file');
  });
});

describe('rovingIndex', () => {
  it('moves along a row with Left and Right, and wraps round', () => {
    expect(rovingIndex('ArrowRight', 0, 10, 'horizontal')).toBe(1);
    expect(rovingIndex('ArrowRight', 9, 10, 'horizontal')).toBe(0);
    expect(rovingIndex('ArrowLeft', 0, 10, 'horizontal')).toBe(9);
    expect(rovingIndex('ArrowLeft', 4, 10, 'horizontal')).toBe(3);
  });

  it('moves along a column with Up and Down', () => {
    expect(rovingIndex('ArrowDown', 0, 5, 'vertical')).toBe(1);
    expect(rovingIndex('ArrowUp', 0, 5, 'vertical')).toBe(4);
  });

  it('jumps to the ends with Home and End', () => {
    expect(rovingIndex('Home', 3, 5, 'vertical')).toBe(0);
    expect(rovingIndex('End', 3, 5, 'horizontal')).toBe(4);
  });

  it('leaves every other key alone, the arrows of the other axis included', () => {
    expect(rovingIndex('ArrowDown', 2, 5, 'horizontal')).toBeNull();
    expect(rovingIndex('ArrowLeft', 2, 5, 'vertical')).toBeNull();
    expect(rovingIndex('Tab', 2, 5, 'horizontal')).toBeNull();
    expect(rovingIndex('Enter', 2, 5, 'vertical')).toBeNull();
    expect(rovingIndex('ArrowRight', 0, 0, 'horizontal')).toBeNull();
  });
});
