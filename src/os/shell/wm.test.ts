import { describe, expect, it } from 'vitest';
import { getApp } from '../registry';
import type { AppId } from '../types';
import {
  FLOAT_MIN_WIDTH,
  ICONS_CLEAR,
  MARGIN,
  STEP,
  clampRect,
  displayRect,
  emptyState,
  findWindow,
  startRect,
  topWindow,
  wmReducer,
  type Win,
  type WmAction,
  type WmState,
} from './wm';

const VIEWPORT = { width: 1200, height: 800 };

function run(actions: WmAction[], start: WmState = emptyState(VIEWPORT)): WmState {
  return actions.reduce(wmReducer, start);
}

function open(...ids: AppId[]): WmState {
  return run(ids.map((appId) => ({ type: 'open', appId })));
}

function win(state: WmState, id: string) {
  const found = findWindow(state, id);
  if (!found) {
    throw new Error(`No window "${id}".`);
  }
  return found;
}

function shown(state: WmState, id: string) {
  return displayRect(win(state, id), state.viewport);
}

describe('open and close', () => {
  it('opens a window at the default size with the registry title, on top', () => {
    const state = open('contact');
    const contact = win(state, 'contact');
    expect(contact.title).toBe(getApp('contact').title);
    expect(contact.rect).toMatchObject(getApp('contact').defaultSize);
    expect(contact.snap).toBe('none');
    expect(topWindow(state)?.id).toBe('contact');
  });

  it('opens a new window centred, 16 pixels down, stepped by 24 for each open window', () => {
    const state = open('contact', 'terminal');
    const contact = getApp('contact').defaultSize;
    const terminal = getApp('terminal').defaultSize;
    expect(win(state, 'contact').rect).toMatchObject({
      x: Math.round((VIEWPORT.width - contact.width) / 2),
      y: 16,
    });
    expect(win(state, 'terminal').rect).toMatchObject({
      x: Math.round((VIEWPORT.width - terminal.width) / 2) + 24,
      y: 16 + 24,
    });
  });

  it('opens a content window as tall as the room above the dock, and keeps its step', () => {
    const state = open('contact', 'experience');
    const experience = win(state, 'experience');
    // 800 high, less 16 above and 16 below, less the 24 step.
    expect(experience.rect.y).toBe(16 + 24);
    expect(experience.rect.height).toBe(VIEWPORT.height - 2 * 16 - 24);
    expect(shown(state, 'experience')).toEqual(experience.rect);
    // A tall workspace keeps the size the registry asks for.
    const tall = run([{ type: 'open', appId: 'experience' }], emptyState({ width: 1920, height: 964 }));
    expect(win(tall, 'experience').rect.height).toBe(getApp('experience').defaultSize.height);
  });

  it('repeats the step after four windows', () => {
    const state = open('contact', 'terminal', 'files', 'results', 'experience');
    expect(win(state, 'experience').rect.y).toBe(16);
    expect(win(state, 'results').rect.y).toBe(16 + 3 * 24);
  });

  it('never starts a window over the desktop icons on a wide desk', () => {
    const wide = wmReducer(emptyState({ width: FLOAT_MIN_WIDTH, height: 700 }), {
      type: 'open',
      appId: 'orderbook',
    });
    expect(win(wide, 'orderbook').rect.x).toBeGreaterThanOrEqual(ICONS_CLEAR);
    expect(ICONS_CLEAR).toBe(124);
    const narrow = wmReducer(emptyState({ width: FLOAT_MIN_WIDTH - 1, height: 700 }), {
      type: 'open',
      appId: 'contact',
    });
    // A narrow desk centres the window with no floor.
    expect(win(narrow, 'contact').rect.x).toBe(
      Math.round((FLOAT_MIN_WIDTH - 1 - getApp('contact').defaultSize.width) / 2),
    );
  });

  it('brings a closed window back where it was, to the pixel, with its snap', () => {
    let state = open('contact', 'chess');
    state = wmReducer(state, { type: 'move', id: 'contact', x: 333, y: 111 });
    state = wmReducer(state, { type: 'resize', id: 'contact', width: 500, height: 333 });
    state = wmReducer(state, { type: 'snap', id: 'chess', snap: 'left' });
    const before = { contact: win(state, 'contact').rect, chess: win(state, 'chess').rect };
    state = wmReducer(state, { type: 'close', id: 'contact' });
    state = wmReducer(state, { type: 'close', id: 'chess' });
    state = wmReducer(state, { type: 'open', appId: 'terminal' });
    state = wmReducer(state, { type: 'open', appId: 'contact' });
    state = wmReducer(state, { type: 'open', appId: 'chess' });
    expect(win(state, 'contact').rect).toEqual(before.contact);
    expect(win(state, 'chess').rect).toEqual(before.chess);
    expect(win(state, 'chess').snap).toBe('left');
  });

  it('resets to the Summary alone at its start, and forgets every place', () => {
    let state = open('contact', 'chess', 'terminal', 'files', 'results', 'orbit');
    state = wmReducer(state, { type: 'close', id: 'contact' });
    state = wmReducer(state, { type: 'reset' });
    expect(state.windows.map((item) => item.id)).toEqual(['home']);
    expect(win(state, 'home').rect).toEqual(startRect(VIEWPORT));
    expect(state.remembered).toEqual({});
    expect(startRect({ width: 1440, height: 784 })).toEqual({ x: 220, y: 16, width: 1000, height: 752 });
    expect(startRect({ width: 1024, height: 652 })).toEqual({ x: 124, y: 16, width: 884, height: 620 });
  });

  it('keeps one window per app: opening again raises it and takes the new arguments', () => {
    const state = run([
      { type: 'open', appId: 'viewer', args: { sym: 'ORBIT' } },
      { type: 'open', appId: 'chess' },
      { type: 'open', appId: 'viewer', args: { sym: 'MMSIM' } },
    ]);
    expect(state.windows.map((item) => item.id)).toEqual(['viewer', 'chess']);
    expect(topWindow(state)?.id).toBe('viewer');
    expect(win(state, 'viewer').args).toEqual({ sym: 'MMSIM' });
  });

  it('keeps the old arguments when an app is opened again without any', () => {
    const state = run([
      { type: 'open', appId: 'viewer', args: { sym: 'ORBIT' } },
      { type: 'open', appId: 'viewer' },
    ]);
    expect(win(state, 'viewer').args).toEqual({ sym: 'ORBIT' });
  });

  it('closes a window and gives the focus to the next one down', () => {
    const state = run([{ type: 'close', id: 'chess' }], open('contact', 'terminal', 'chess'));
    expect(state.windows.map((item) => item.id)).toEqual(['contact', 'terminal']);
    expect(topWindow(state)?.id).toBe('terminal');
  });

  it('ignores a close for a window that is not open', () => {
    const state = open('contact');
    expect(wmReducer(state, { type: 'close', id: 'chess' })).toBe(state);
  });
});

describe('focus and stacking order', () => {
  it('raises the focused window above the others', () => {
    const state = run([{ type: 'focus', id: 'contact' }], open('contact', 'terminal', 'chess'));
    expect(topWindow(state)?.id).toBe('contact');
    const order = [...state.windows].sort((a, b) => a.z - b.z).map((item) => item.id);
    expect(order).toEqual(['terminal', 'chess', 'contact']);
  });

  it('does nothing when the window is already on top or is not open', () => {
    const state = open('contact', 'terminal');
    expect(wmReducer(state, { type: 'focus', id: 'terminal' })).toBe(state);
    expect(wmReducer(state, { type: 'focus', id: 'chess' })).toBe(state);
  });

  it('cycles forward and back in the order the windows were opened', () => {
    let state = open('contact', 'terminal', 'chess');
    state = wmReducer(state, { type: 'cycle', dir: 1 });
    expect(topWindow(state)?.id).toBe('contact');
    state = wmReducer(state, { type: 'cycle', dir: 1 });
    expect(topWindow(state)?.id).toBe('terminal');
    state = wmReducer(state, { type: 'cycle', dir: -1 });
    expect(topWindow(state)?.id).toBe('contact');
    state = wmReducer(state, { type: 'cycle', dir: -1 });
    expect(topWindow(state)?.id).toBe('chess');
  });

  it('leaves a single window or an empty desk alone when cycling', () => {
    const one = open('contact');
    expect(wmReducer(one, { type: 'cycle', dir: 1 })).toBe(one);
    const none = emptyState(VIEWPORT);
    expect(wmReducer(none, { type: 'cycle', dir: 1 })).toBe(none);
  });
});

describe('move', () => {
  it('moves to a point and by a step', () => {
    let state = run([{ type: 'move', id: 'contact', x: 200, y: 120 }], open('contact'));
    expect(win(state, 'contact').rect).toMatchObject({ x: 200, y: 120 });
    state = wmReducer(state, { type: 'moveBy', id: 'contact', dx: STEP, dy: -STEP });
    expect(win(state, 'contact').rect).toMatchObject({ x: 200 + STEP, y: 120 - STEP });
  });

  it('keeps the window inside the workspace', () => {
    const size = getApp('contact').defaultSize;
    let state = run([{ type: 'move', id: 'contact', x: -500, y: -500 }], open('contact'));
    expect(win(state, 'contact').rect).toMatchObject({ x: MARGIN, y: MARGIN });
    state = wmReducer(state, { type: 'move', id: 'contact', x: 5000, y: 5000 });
    expect(win(state, 'contact').rect).toMatchObject({
      x: VIEWPORT.width - MARGIN - size.width,
      y: VIEWPORT.height - MARGIN - size.height,
    });
  });

  it('frees a snapped window at its remembered size when it is moved', () => {
    const size = getApp('contact').defaultSize;
    const state = run(
      [
        { type: 'snap', id: 'contact', snap: 'max' },
        { type: 'moveBy', id: 'contact', dx: STEP, dy: STEP },
      ],
      open('contact'),
    );
    expect(win(state, 'contact').snap).toBe('none');
    expect(win(state, 'contact').rect).toEqual({ x: MARGIN + STEP, y: MARGIN + STEP, ...size });
  });
});

describe('resize', () => {
  it('resizes to a size and by a step, from the top left corner', () => {
    let state = run(
      [
        { type: 'move', id: 'contact', x: 100, y: 100 },
        { type: 'resize', id: 'contact', width: 500, height: 450 },
      ],
      open('contact'),
    );
    expect(win(state, 'contact').rect).toEqual({ x: 100, y: 100, width: 500, height: 450 });
    state = wmReducer(state, { type: 'resizeBy', id: 'contact', dw: STEP, dh: -STEP });
    expect(win(state, 'contact').rect).toEqual({
      x: 100,
      y: 100,
      width: 500 + STEP,
      height: 450 - STEP,
    });
  });

  it('never goes below the minimum size of the app', () => {
    const min = getApp('contact').minSize;
    const state = run([{ type: 'resize', id: 'contact', width: 10, height: 10 }], open('contact'));
    expect(win(state, 'contact').rect).toMatchObject(min);
  });

  it('never grows past the edge of the workspace', () => {
    const state = run(
      [
        { type: 'move', id: 'contact', x: 300, y: 200 },
        { type: 'resize', id: 'contact', width: 5000, height: 5000 },
      ],
      open('contact'),
    );
    expect(win(state, 'contact').rect).toEqual({
      x: 300,
      y: 200,
      width: VIEWPORT.width - MARGIN - 300,
      height: VIEWPORT.height - MARGIN - 200,
    });
  });

  it('starts from the size on screen when the window is snapped', () => {
    const state = run(
      [
        { type: 'snap', id: 'contact', snap: 'left' },
        { type: 'resizeBy', id: 'contact', dw: -STEP, dh: -STEP },
      ],
      open('contact'),
    );
    const half = Math.floor((VIEWPORT.width - 3 * MARGIN) / 2);
    expect(win(state, 'contact').snap).toBe('none');
    expect(win(state, 'contact').rect).toEqual({
      x: MARGIN,
      y: MARGIN,
      width: half - STEP,
      height: VIEWPORT.height - 2 * MARGIN - STEP,
    });
  });
});

describe('snap, maximise and restore', () => {
  it('snaps left and right into two halves with a gutter', () => {
    const state = run(
      [
        { type: 'snap', id: 'contact', snap: 'left' },
        { type: 'snap', id: 'terminal', snap: 'right' },
      ],
      open('contact', 'terminal'),
    );
    const left = shown(state, 'contact');
    const right = shown(state, 'terminal');
    expect(left).toEqual({ x: 8, y: 8, width: 588, height: 784 });
    expect(right).toEqual({ x: 604, y: 8, width: 588, height: 784 });
    expect(right.x - (left.x + left.width)).toBe(MARGIN);
  });

  it('maximises to the workspace less the margin, then restores the old rectangle', () => {
    const before = open('contact');
    const old = win(before, 'contact').rect;
    let state = wmReducer(before, { type: 'toggleMax', id: 'contact' });
    expect(win(state, 'contact').snap).toBe('max');
    expect(shown(state, 'contact')).toEqual({ x: 8, y: 8, width: 1184, height: 784 });
    state = wmReducer(state, { type: 'toggleMax', id: 'contact' });
    expect(win(state, 'contact').snap).toBe('none');
    expect(shown(state, 'contact')).toEqual(old);
  });

  it('restores from a snap with snap "none"', () => {
    const before = open('contact');
    const state = run(
      [
        { type: 'snap', id: 'contact', snap: 'right' },
        { type: 'snap', id: 'contact', snap: 'none' },
      ],
      before,
    );
    expect(shown(state, 'contact')).toEqual(win(before, 'contact').rect);
  });

  it('puts the place and the snap back with "setGeometry" (Esc in move mode)', () => {
    const before = open('contact');
    const { rect, snap } = win(before, 'contact');
    const moved = run(
      [
        { type: 'moveBy', id: 'contact', dx: 64, dy: 64 },
        { type: 'snap', id: 'contact', snap: 'left' },
      ],
      before,
    );
    const state = wmReducer(moved, { type: 'setGeometry', id: 'contact', rect, snap });
    expect(win(state, 'contact')).toEqual(win(before, 'contact'));
    // Nothing to put back: the same state comes out.
    expect(wmReducer(state, { type: 'setGeometry', id: 'contact', rect, snap })).toBe(state);
  });

  it('keeps the title, the arguments and the order when the place is put back', () => {
    const before = run([{ type: 'open', appId: 'chess' }], open('viewer'));
    const { rect, snap } = win(before, 'viewer');
    const changed = run(
      [
        { type: 'moveBy', id: 'viewer', dx: 64, dy: 64 },
        { type: 'setTitle', id: 'viewer', title: 'A new title' },
        { type: 'open', appId: 'viewer', args: { sym: 'FEMTO' } },
      ],
      before,
    );
    const state = wmReducer(changed, { type: 'setGeometry', id: 'viewer', rect, snap });
    expect(win(state, 'viewer')).toEqual({
      ...win(changed, 'viewer'),
      rect,
      snap,
    });
    expect(win(state, 'viewer').title).toBe('A new title');
    expect(win(state, 'viewer').args).toEqual({ sym: 'FEMTO' });
    expect(topWindow(state)?.id).toBe('viewer');
  });
});

describe('tile', () => {
  it('puts the open windows side by side in equal columns, in the order they were opened', () => {
    const viewport = { width: 1440, height: 792 };
    let state = emptyState(viewport);
    state = wmReducer(state, { type: 'open', appId: 'home' });
    state = wmReducer(state, { type: 'open', appId: 'chess' });
    state = wmReducer(state, { type: 'open', appId: 'contact' });
    state = wmReducer(state, { type: 'snap', id: 'chess', snap: 'max' });
    const tiled = wmReducer(state, { type: 'tile' });
    const rects = tiled.windows.map((win) => displayRect(win, viewport));
    expect(tiled.windows.map((win) => win.snap)).toEqual(['none', 'none', 'none']);
    expect(rects.map((rect) => rect.x)).toEqual([8, 485, 962]);
    for (const rect of rects) {
      expect(rect).toMatchObject({ y: 8, width: 469, height: 776 });
    }
    // The stacking order stays as it was.
    expect(topWindow(tiled)?.id).toBe('contact');
  });

  it('gives one window the whole desk, and leaves an empty desk alone', () => {
    const viewport = { width: 1000, height: 700 };
    const one = wmReducer(wmReducer(emptyState(viewport), { type: 'open', appId: 'contact' }), {
      type: 'tile',
    });
    expect(displayRect(one.windows[0] as Win, viewport)).toEqual({ x: 8, y: 8, width: 984, height: 684 });
    const empty = emptyState(viewport);
    expect(wmReducer(empty, { type: 'tile' })).toBe(empty);
  });

  it('never makes a window smaller than its app allows', () => {
    const viewport = { width: 700, height: 600 };
    let state = emptyState(viewport);
    for (const appId of ['home', 'chess', 'orderbook'] as const) {
      state = wmReducer(state, { type: 'open', appId });
    }
    const tiled = wmReducer(state, { type: 'tile' });
    for (const win of tiled.windows) {
      const rect = displayRect(win, viewport);
      expect(rect.width).toBeGreaterThanOrEqual(360);
      expect(rect.x + rect.width).toBeLessThanOrEqual(viewport.width - 8);
    }
  });
});

describe('viewport', () => {
  it('pulls windows back inside when the workspace shrinks', () => {
    const start = run([{ type: 'move', id: 'contact', x: 700, y: 370 }], open('contact'));
    const size = getApp('contact').defaultSize;
    const state = wmReducer(start, { type: 'viewport', size: { width: 800, height: 600 } });
    expect(state.viewport).toEqual({ width: 800, height: 600 });
    expect(win(state, 'contact').rect).toEqual({
      x: 800 - MARGIN - size.width,
      y: 600 - MARGIN - size.height,
      ...size,
    });
  });

  it('shrinks a window that is larger than the workspace, down to its minimum', () => {
    const app = getApp('chess');
    const state = wmReducer(open('chess'), { type: 'viewport', size: { width: 500, height: 300 } });
    const rect = win(state, 'chess').rect;
    expect(rect.width).toBe(Math.max(app.minSize.width, 500 - 2 * MARGIN));
    expect(rect.height).toBe(Math.max(app.minSize.height, 300 - 2 * MARGIN));
    expect(rect.x).toBe(MARGIN);
    expect(rect.y).toBe(MARGIN);
  });

  it('follows the workspace when a window is snapped', () => {
    const start = run([{ type: 'snap', id: 'contact', snap: 'max' }], open('contact'));
    const state = wmReducer(start, { type: 'viewport', size: { width: 1000, height: 700 } });
    expect(shown(state, 'contact')).toEqual({ x: 8, y: 8, width: 984, height: 684 });
  });

  it('keeps the same window list when nothing has to move', () => {
    const start = open('contact');
    const state = wmReducer(start, { type: 'viewport', size: { width: 1300, height: 900 } });
    expect(state.windows).toBe(start.windows);
    expect(state.viewport).toEqual({ width: 1300, height: 900 });
  });

  it('ignores an empty measurement', () => {
    const start = open('contact');
    expect(wmReducer(start, { type: 'viewport', size: { width: 0, height: 0 } })).toBe(start);
  });
});

describe('titles', () => {
  it('lets an app change the title of its window', () => {
    const state = run([{ type: 'setTitle', id: 'viewer', title: 'Orbit' }], open('viewer'));
    expect(win(state, 'viewer').title).toBe('Orbit');
    expect(wmReducer(state, { type: 'setTitle', id: 'viewer', title: 'Orbit' })).toBe(state);
  });
});

describe('clampRect', () => {
  it('rounds to whole pixels', () => {
    const rect = clampRect({ x: 10.4, y: 20.6, width: 300.5, height: 200.2 }, { width: 100, height: 100 }, VIEWPORT);
    expect(rect).toEqual({ x: 10, y: 21, width: 301, height: 200 });
  });
});
