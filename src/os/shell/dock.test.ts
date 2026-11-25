import { describe, expect, it } from 'vitest';
import { findNode } from '../shared/deskTree';
import { APP_IDS } from '../types';
import { DESKTOP_PATHS, appForNode } from './DesktopIcons';
import { DOCK_GROUPS, dockLabel } from './Dock';
import { rovingIndex } from './roving';

describe('dock groups', () => {
  it('hold every app once, and nothing else', () => {
    const ids = DOCK_GROUPS.flat();
    expect([...ids].sort()).toEqual([...APP_IDS].sort());
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('dockLabel', () => {
  it('names the app, its mnemonic and whether it is running', () => {
    expect(dockLabel('Market Maker', 'MM', false)).toBe('Market Maker, MM');
    expect(dockLabel('Market Maker', 'MM', true)).toBe('Market Maker, MM, running');
  });
});

describe('desktop icons', () => {
  it('point at files and folders that are in the desk tree', () => {
    const nodes = DESKTOP_PATHS.map((path) => findNode(path));
    expect(nodes.map((node) => node?.kind)).toEqual(['file', 'folder', 'folder', 'file', 'file']);
    expect(nodes.map((node) => (node ? appForNode(node) : null))).toEqual([
      'viewer',
      'files',
      'files',
      'viewer',
      'viewer',
    ]);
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
