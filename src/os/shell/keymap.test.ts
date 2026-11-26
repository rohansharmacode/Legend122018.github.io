import { describe, expect, it } from 'vitest';
import { SHORTCUTS, keyAction, type KeyInput } from './keymap';
import { STEP } from './wm';

function key(code: string, extra: Partial<KeyInput> = {}): KeyInput {
  const named = code.startsWith('Key') ? code.slice(3).toLowerCase() : code;
  return {
    key: named,
    code,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    ...extra,
  };
}

const alt = { altKey: true };

describe('chords', () => {
  it('opens the Menu with Ctrl+K or Cmd+K', () => {
    expect(keyAction(key('KeyK', { ctrlKey: true }), null)).toEqual({ type: 'launcher' });
    expect(keyAction(key('KeyK', { metaKey: true }), null)).toEqual({ type: 'launcher' });
    expect(keyAction(key('KeyK'), null)).toBeNull();
  });

  it('opens Help with "?", outside move and resize modes only', () => {
    expect(keyAction(key('Slash', { key: '?', shiftKey: true }), null)).toEqual({ type: 'help' });
    expect(keyAction(key('Slash', { key: '?', shiftKey: true }), 'move')).toBeNull();
    expect(keyAction(key('Slash', { key: '?', ctrlKey: true }), null)).toBeNull();
  });

  it('switches window with Alt+. and Alt+,', () => {
    expect(keyAction(key('Period', alt), null)).toEqual({ type: 'cycle', dir: 1 });
    expect(keyAction(key('Comma', alt), null)).toEqual({ type: 'cycle', dir: -1 });
  });

  it('closes, moves and resizes with Alt and a letter', () => {
    expect(keyAction(key('KeyW', alt), null)).toEqual({ type: 'close' });
    expect(keyAction(key('KeyM', alt), null)).toEqual({ type: 'mode', mode: 'move' });
    expect(keyAction(key('KeyR', alt), null)).toEqual({ type: 'mode', mode: 'resize' });
  });

  it('floats or tiles the focused window with Alt+T', () => {
    expect(keyAction(key('KeyT', alt), null)).toEqual({ type: 'float' });
  });

  it('matches letters by position, so Option on a Mac still works', () => {
    // Option+W types another character on a Mac keyboard. The code stays KeyW.
    const typed = String.fromCharCode(0x2211);
    expect(keyAction({ ...key('KeyW', alt), key: typed }, null)).toEqual({ type: 'close' });
  });

  it('leaves plain keys and other chords to the page', () => {
    expect(keyAction(key('KeyW'), null)).toBeNull();
    expect(keyAction(key('KeyW', { altKey: true, ctrlKey: true }), null)).toBeNull();
    expect(keyAction(key('KeyP', alt), null)).toBeNull();
    for (const name of ['ArrowLeft', 'Enter', 'Escape', 'Tab']) {
      expect(keyAction(key(name), null)).toBeNull();
    }
  });
});

describe('move mode', () => {
  it('moves by one step for each arrow', () => {
    expect(keyAction(key('ArrowLeft'), 'move')).toEqual({ type: 'nudge', dx: -STEP, dy: 0 });
    expect(keyAction(key('ArrowRight'), 'move')).toEqual({ type: 'nudge', dx: STEP, dy: 0 });
    expect(keyAction(key('ArrowUp'), 'move')).toEqual({ type: 'nudge', dx: 0, dy: -STEP });
    expect(keyAction(key('ArrowDown'), 'move')).toEqual({ type: 'nudge', dx: 0, dy: STEP });
  });

  it('places the window with Shift and an arrow: first, last, maximise, restore', () => {
    const shift = { shiftKey: true };
    expect(keyAction(key('ArrowLeft', shift), 'move')).toEqual({ type: 'place', place: 'first' });
    expect(keyAction(key('ArrowRight', shift), 'move')).toEqual({ type: 'place', place: 'last' });
    expect(keyAction(key('ArrowUp', shift), 'move')).toEqual({ type: 'place', place: 'max' });
    expect(keyAction(key('ArrowDown', shift), 'move')).toEqual({ type: 'place', place: 'restore' });
  });

  it('drops with Enter, cancels with Esc and lets Tab leave', () => {
    expect(keyAction(key('Enter'), 'move')).toEqual({ type: 'drop' });
    expect(keyAction(key('Escape'), 'move')).toEqual({ type: 'cancel' });
    expect(keyAction(key('Tab'), 'move')).toEqual({ type: 'leave' });
    expect(keyAction(key('Tab', { shiftKey: true }), 'move')).toEqual({ type: 'leave' });
  });

  it('still takes the chords', () => {
    expect(keyAction(key('KeyR', alt), 'move')).toEqual({ type: 'mode', mode: 'resize' });
  });
});

describe('resize mode', () => {
  it('resizes by one step for each arrow and does not snap', () => {
    expect(keyAction(key('ArrowRight'), 'resize')).toEqual({ type: 'nudge', dx: STEP, dy: 0 });
    expect(keyAction(key('ArrowUp'), 'resize')).toEqual({ type: 'nudge', dx: 0, dy: -STEP });
    expect(keyAction(key('ArrowLeft', { shiftKey: true }), 'resize')).toBeNull();
    expect(keyAction(key('Enter'), 'resize')).toEqual({ type: 'drop' });
    expect(keyAction(key('Escape'), 'resize')).toEqual({ type: 'cancel' });
  });
});

describe('shortcut list', () => {
  it('names every action in the keyboard map', () => {
    const actions = SHORTCUTS.map((shortcut) => shortcut.action).join(' | ');
    for (const word of ['Menu', 'Next', 'Previous', 'Close', 'Float or tile', 'Move', 'Place', 'Resize', 'plain']) {
      expect(actions).toContain(word);
    }
  });

  it('gives every action a button, or says how to do it without one', () => {
    for (const shortcut of SHORTCUTS) {
      const covered = shortcut.buttons.length > 0 || Boolean(shortcut.also?.startsWith('No button.'));
      expect(covered, shortcut.action).toBe(true);
    }
  });
});
