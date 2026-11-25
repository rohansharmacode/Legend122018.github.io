import { describe, expect, it } from 'vitest';
import { pressKey, toggleFolder, visibleRows, type TreeState } from './nav';
import type { DeskFile, DeskNode } from '../../shared/deskTree';

function file(folder: string, name: string): DeskFile {
  return { kind: 'file', name, path: folder ? `${folder}/${name}` : name, note: name, lines: [name] };
}

const tree: DeskNode[] = [
  { kind: 'folder', name: 'alpha', path: 'alpha', note: '2 things', children: [file('alpha', 'one.txt'), file('alpha', 'two.txt')] },
  { kind: 'folder', name: 'beta', path: 'beta', note: '1 thing', children: [file('beta', 'three.txt')] },
  file('', 'top.txt'),
  file('', 'about.txt'),
];

function state(selected: string, ...expanded: string[]): TreeState {
  return { selected, expanded: new Set(expanded) };
}

function paths(expanded: string[]): string[] {
  return visibleRows(tree, new Set(expanded)).map((row) => row.node.path);
}

describe('visibleRows', () => {
  it('shows children only under an open folder', () => {
    expect(paths([])).toEqual(['alpha', 'beta', 'top.txt', 'about.txt']);
    expect(paths(['alpha'])).toEqual(['alpha', 'alpha/one.txt', 'alpha/two.txt', 'beta', 'top.txt', 'about.txt']);
  });

  it('gives each row its level, parent and place among its siblings', () => {
    const rows = visibleRows(tree, new Set(['alpha']));
    expect(rows[0]).toMatchObject({ level: 1, position: 1, setSize: 4 });
    expect(rows[2]).toMatchObject({ level: 2, parent: 'alpha', position: 2, setSize: 2 });
  });
});

describe('pressKey', () => {
  it('moves down and up through the visible rows and stops at the ends', () => {
    expect(pressKey(tree, state('alpha', 'alpha'), 'ArrowDown').state.selected).toBe('alpha/one.txt');
    expect(pressKey(tree, state('alpha/two.txt', 'alpha'), 'ArrowDown').state.selected).toBe('beta');
    expect(pressKey(tree, state('beta'), 'ArrowUp').state.selected).toBe('alpha');
    expect(pressKey(tree, state('alpha'), 'ArrowUp').state.selected).toBe('alpha');
    expect(pressKey(tree, state('about.txt'), 'ArrowDown').state.selected).toBe('about.txt');
  });

  it('jumps to the first and last row', () => {
    expect(pressKey(tree, state('beta'), 'Home').state.selected).toBe('alpha');
    expect(pressKey(tree, state('beta'), 'End').state.selected).toBe('about.txt');
  });

  it('opens a closed folder with Right, then steps into it', () => {
    const opened = pressKey(tree, state('beta'), 'ArrowRight');
    expect(opened.state.expanded.has('beta')).toBe(true);
    expect(opened.state.selected).toBe('beta');
    expect(pressKey(tree, opened.state, 'ArrowRight').state.selected).toBe('beta/three.txt');
  });

  it('closes an open folder with Left, and steps out of a file to its folder', () => {
    const closed = pressKey(tree, state('alpha', 'alpha'), 'ArrowLeft');
    expect(closed.state.expanded.has('alpha')).toBe(false);
    expect(pressKey(tree, state('alpha/two.txt', 'alpha'), 'ArrowLeft').state.selected).toBe('alpha');
    expect(pressKey(tree, state('top.txt'), 'ArrowLeft').state.selected).toBe('top.txt');
  });

  it('opens a file with Enter and toggles a folder with Enter', () => {
    const opened = pressKey(tree, state('alpha/one.txt', 'alpha'), 'Enter');
    expect(opened.open?.path).toBe('alpha/one.txt');
    const toggled = pressKey(tree, state('alpha', 'alpha'), 'Enter');
    expect(toggled.open).toBeUndefined();
    expect(toggled.state.expanded.has('alpha')).toBe(false);
  });

  it('jumps to the next visible name that starts with a typed letter, and wraps', () => {
    expect(pressKey(tree, state('alpha'), 't').state.selected).toBe('top.txt');
    expect(pressKey(tree, state('alpha', 'alpha'), 'T').state.selected).toBe('alpha/two.txt');
    expect(pressKey(tree, state('alpha/two.txt', 'alpha'), 't').state.selected).toBe('top.txt');
    expect(pressKey(tree, state('about.txt'), 'a').state.selected).toBe('alpha');
    expect(pressKey(tree, state('alpha'), 'z').state.selected).toBe('alpha');
  });

  it('leaves Tab and other keys alone', () => {
    for (const key of ['Tab', 'Escape', 'F5', ' ']) {
      expect(pressKey(tree, state('alpha'), key).handled).toBe(false);
    }
    expect(pressKey(tree, state('alpha'), 'ArrowDown').handled).toBe(true);
  });

  it('recovers when the selected row is no longer on screen', () => {
    expect(pressKey(tree, state('alpha/one.txt'), 'ArrowDown').state.selected).toBe('alpha');
  });
});

describe('toggleFolder', () => {
  it('adds and removes a folder without touching the old state', () => {
    const before = state('alpha');
    const after = toggleFolder(before, 'alpha');
    expect(after.expanded.has('alpha')).toBe(true);
    expect(before.expanded.has('alpha')).toBe(false);
    expect(toggleFolder(after, 'alpha').expanded.has('alpha')).toBe(false);
  });
});
