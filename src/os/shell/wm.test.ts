import { describe, expect, it } from 'vitest';
import { getApp } from '../registry';
import type { AppId, Size } from '../types';
import {
  GAP,
  MARGIN,
  STEP,
  TAB_H,
  TILE_LEFT,
  clampRect,
  displayRect,
  emptyState,
  findWindow,
  fullRect,
  layout,
  startRect,
  tileRects,
  topWindow,
  wmReducer,
  type WmAction,
  type WmState,
} from './wm';

/** The workspaces of section 4: a 32px bar and an 80px dock row taken off the page. */
const W1440: Size = { width: 1440, height: 788 };
const W1280: Size = { width: 1280, height: 688 };
const W1024: Size = { width: 1024, height: 656 };

function run(actions: WmAction[], start: WmState = emptyState(W1440)): WmState {
  return actions.reduce(wmReducer, start);
}

function open(ids: AppId[], viewport: Size = W1440): WmState {
  return run(
    ids.map((appId) => ({ type: 'open', appId })),
    emptyState(viewport),
  );
}

function win(state: WmState, id: string) {
  const found = findWindow(state, id);
  if (!found) {
    throw new Error(`No window "${id}".`);
  }
  return found;
}

function shown(state: WmState, id: string) {
  return displayRect(win(state, id), state);
}

function role(state: WmState, id: string) {
  return layout(state).placed.get(id)?.role;
}

describe('tiles', () => {
  it('gives the rectangles of section 4 at 1440x900', () => {
    expect(tileRects(2, W1440)).toEqual([
      { x: 118, y: 10, width: 651, height: 768 },
      { x: 779, y: 10, width: 651, height: 768 },
    ]);
    expect(tileRects(3, W1440)).toEqual([
      { x: 118, y: 10, width: 651, height: 768 },
      { x: 779, y: 10, width: 651, height: 379 },
      { x: 779, y: 399, width: 651, height: 379 },
    ]);
    expect(tileRects(4, W1440)).toEqual([
      { x: 118, y: 10, width: 651, height: 379 },
      { x: 779, y: 10, width: 651, height: 379 },
      { x: 118, y: 399, width: 651, height: 379 },
      { x: 779, y: 399, width: 651, height: 379 },
    ]);
  });

  it('gives the rectangles of section 4 at 1280x800 and 1024x768', () => {
    expect(tileRects(2, W1280).map((rect) => [rect.x, rect.width, rect.height])).toEqual([
      [118, 571, 668],
      [699, 571, 668],
    ]);
    expect(tileRects(3, W1280).slice(1).map((rect) => [rect.y, rect.height])).toEqual([
      [10, 329],
      [349, 329],
    ]);
    expect(tileRects(2, W1024).map((rect) => [rect.x, rect.width, rect.height])).toEqual([
      [118, 443, 636],
      [571, 443, 636],
    ]);
    expect(tileRects(4, W1024).map((rect) => [rect.x, rect.y, rect.width, rect.height])).toEqual([
      [118, 10, 443, 313],
      [571, 10, 443, 313],
      [118, 333, 443, 313],
      [571, 333, 443, 313],
    ]);
  });

  it('keeps even gaps and gives a spare pixel to the right or lower tile', () => {
    const odd = { width: 1441, height: 789 };
    const [a, b, , d] = tileRects(4, odd);
    expect(a?.width).toBe(651);
    expect(b?.width).toBe(652);
    expect(d?.height).toBe(380);
    expect((b?.x ?? 0) - ((a?.x ?? 0) + (a?.width ?? 0))).toBe(GAP);
    expect((b?.x ?? 0) + (b?.width ?? 0)).toBe(odd.width - MARGIN);
  });

  it('puts one window alone at its start rectangle, not in a tile', () => {
    expect(startRect(W1440)).toEqual({ x: 220, y: 16, width: 1000, height: 756 });
    expect(startRect(W1280)).toEqual({ x: 140, y: 16, width: 1000, height: 656 });
    expect(startRect(W1024)).toEqual({ x: 124, y: 16, width: 884, height: 624 });
    const state = run([{ type: 'reset' }]);
    expect(role(state, 'home')).toBe('alone');
    expect(shown(state, 'home')).toEqual(startRect(W1440));
  });

  it("puts another app alone at its default size, centred, 16 pixels down", () => {
    const state = open(['contact']);
    const { width, height } = getApp('contact').defaultSize;
    expect(shown(state, 'contact')).toEqual({
      x: Math.round((W1440.width - width) / 2),
      y: 16,
      width,
      height,
    });
    // A tall default size is cut to the room above the dock.
    const files = open(['files']);
    expect(shown(files, 'files').height).toBe(W1440.height - 32);
  });

  it('tiles two to four windows in open order, and a new window goes last with the focus', () => {
    const state = open(['home', 'chess', 'experience', 'results']);
    expect(state.windows.map((item) => item.id)).toEqual(['home', 'chess', 'experience', 'results']);
    expect(topWindow(state)?.id).toBe('results');
    expect(['home', 'chess', 'experience', 'results'].map((id) => shown(state, id))).toEqual(
      tileRects(4, W1440),
    );
    expect(['home', 'chess', 'experience', 'results'].map((id) => role(state, id))).toEqual([
      'tile',
      'tile',
      'tile',
      'tile',
    ]);
  });

  it('gives nine windows four tiles, and six tabs on the last one', () => {
    const ids: AppId[] = ['home', 'terminal', 'files', 'viewer', 'results', 'experience', 'orderbook', 'chess', 'orbit'];
    const state = open(ids);
    const { placed, tabs } = layout(state);
    expect(tabs?.ids).toEqual(['viewer', 'results', 'experience', 'orderbook', 'chess', 'orbit']);
    // The newest window is on top, so it is the tab on show.
    expect(tabs?.shown).toBe('orbit');
    const last = tileRects(4, W1440)[3];
    expect(tabs?.rect).toEqual({ ...last, height: TAB_H });
    expect(placed.get('orbit')).toMatchObject({
      role: 'tab',
      hidden: false,
      rect: { x: 779, y: 399 + TAB_H, width: 651, height: 379 - TAB_H },
    });
    expect(placed.get('chess')).toMatchObject({ role: 'tab', hidden: true });
    expect(new Set(ids.slice(0, 3).map((id) => placed.get(id)?.role))).toEqual(new Set(['tile']));

    // Focusing a hidden tab shows it.
    const focused = run([{ type: 'focus', id: 'chess' }], state);
    expect(layout(focused).tabs?.shown).toBe('chess');
    expect(layout(focused).placed.get('orbit')?.hidden).toBe(true);
  });

  it('lets tiles be smaller than the smallest size of the app', () => {
    const state = open(['home', 'chess', 'orderbook', 'results'], W1024);
    expect(shown(state, 'chess').height).toBeLessThan(getApp('chess').minSize.height);
  });

  it('fills the workspace with every window on a narrow desk', () => {
    const narrow = { width: 848, height: 600 };
    const state = open(['home', 'chess'], narrow);
    expect(shown(state, 'home')).toEqual(fullRect(narrow));
    expect(shown(state, 'chess')).toEqual(fullRect(narrow));
    expect(role(state, 'chess')).toBe('full');
  });

  it('starts tiles 10 pixels clear of the icon column', () => {
    expect(TILE_LEFT).toBe(118);
    expect(MARGIN).toBe(10);
  });
});

describe('open and close', () => {
  it('opens a window with the registry title, on top', () => {
    const state = open(['contact']);
    const contact = win(state, 'contact');
    expect(contact.title).toBe(getApp('contact').title);
    expect(contact.mode).toBe('tiled');
    expect(contact.max).toBe(false);
    expect(topWindow(state)?.id).toBe('contact');
  });

  it('brings a closed window back to the same place and mode, to the pixel', () => {
    const before = open(['home', 'chess', 'experience', 'results']);
    const rect = shown(before, 'home');
    const closed = run([{ type: 'close', id: 'home' }], before);
    // The others close up: three windows.
    expect(shown(closed, 'chess')).toEqual(tileRects(3, W1440)[0]);
    const again = run([{ type: 'open', appId: 'home' }], closed);
    expect(again.windows.map((item) => item.id)).toEqual(['home', 'chess', 'experience', 'results']);
    expect(shown(again, 'home')).toEqual(rect);
  });

  it('brings a floating window back floating, at its rectangle', () => {
    const state = run(
      [
        { type: 'float', id: 'chess', rect: { x: 300, y: 100, width: 600, height: 500 } },
        { type: 'close', id: 'chess' },
        { type: 'open', appId: 'chess' },
      ],
      open(['home', 'chess']),
    );
    expect(win(state, 'chess').mode).toBe('floating');
    expect(shown(state, 'chess')).toEqual({ x: 300, y: 100, width: 600, height: 500 });
  });

  it('resets to the Summary alone at its start, and forgets every place', () => {
    const state = run(
      [{ type: 'close', id: 'chess' }, { type: 'reset' }, { type: 'open', appId: 'chess' }],
      open(['home', 'chess', 'experience']),
    );
    expect(state.windows.map((item) => item.id)).toEqual(['home', 'chess']);
    const reset = run([{ type: 'reset' }], state);
    expect(reset.windows.map((item) => item.id)).toEqual(['home']);
    expect(shown(reset, 'home')).toEqual(startRect(W1440));
    expect(reset.remembered).toEqual({});
  });

  it('keeps one window per app: opening again raises it and takes the new arguments', () => {
    const state = run(
      [
        { type: 'open', appId: 'viewer', args: { sym: 'ORBIT' } },
        { type: 'open', appId: 'chess' },
        { type: 'open', appId: 'viewer', args: { sym: 'MMSIM' } },
      ],
      emptyState(W1440),
    );
    expect(state.windows.filter((item) => item.appId === 'viewer')).toHaveLength(1);
    expect(win(state, 'viewer').args).toEqual({ sym: 'MMSIM' });
    expect(topWindow(state)?.id).toBe('viewer');
  });

  it('keeps the old arguments when an app is opened again without any', () => {
    const state = run(
      [{ type: 'open', appId: 'viewer', args: { sym: 'ORBIT' } }, { type: 'open', appId: 'viewer' }],
      emptyState(W1440),
    );
    expect(win(state, 'viewer').args).toEqual({ sym: 'ORBIT' });
  });

  it('closes a window and gives the focus to the next one down', () => {
    const state = run([{ type: 'close', id: 'orbit' }], open(['chess', 'orbit']));
    expect(topWindow(state)?.id).toBe('chess');
  });

  it('ignores a close for a window that is not open', () => {
    const state = open(['chess']);
    expect(run([{ type: 'close', id: 'orbit' }], state)).toBe(state);
  });
});

describe('focus and stacking order', () => {
  it('raises the focused window above the others', () => {
    const state = run([{ type: 'focus', id: 'chess' }], open(['chess', 'orbit']));
    expect(topWindow(state)?.id).toBe('chess');
  });

  it('does nothing when the window is already on top or is not open', () => {
    const state = open(['chess', 'orbit']);
    expect(run([{ type: 'focus', id: 'orbit' }], state)).toBe(state);
    expect(run([{ type: 'focus', id: 'files' }], state)).toBe(state);
  });

  it('cycles forward and back in the order the windows were opened', () => {
    const state = open(['chess', 'orbit', 'files']);
    expect(topWindow(run([{ type: 'cycle', dir: 1 }], state))?.id).toBe('chess');
    expect(topWindow(run([{ type: 'cycle', dir: -1 }], state))?.id).toBe('orbit');
  });

  it('leaves a single window or an empty desk alone when cycling', () => {
    const one = open(['chess']);
    expect(run([{ type: 'cycle', dir: 1 }], one)).toBe(one);
    const none = emptyState(W1440);
    expect(run([{ type: 'cycle', dir: 1 }], none)).toBe(none);
  });
});

describe('float and tile', () => {
  it('floats a dragged tile where it was dropped, and the others close up', () => {
    const three = open(['home', 'chess', 'experience']);
    const tile = shown(three, 'chess');
    const state = run(
      [{ type: 'float', id: 'chess', rect: { ...tile, x: tile.x - 100, y: tile.y + 40 } }],
      three,
    );
    expect(win(state, 'chess').mode).toBe('floating');
    expect(role(state, 'chess')).toBe('floating');
    expect(shown(state, 'chess')).toEqual(
      clampRect({ ...tile, x: tile.x - 100, y: tile.y + 40 }, getApp('chess').minSize, W1440),
    );
    // Two columns are left.
    expect(shown(state, 'home')).toEqual(tileRects(2, W1440)[0]);
    expect(shown(state, 'experience')).toEqual(tileRects(2, W1440)[1]);
  });

  it('puts a floating window back at its old place in the order', () => {
    const three = open(['home', 'chess', 'experience']);
    const state = run(
      [
        { type: 'float', id: 'chess', rect: { x: 300, y: 100, width: 500, height: 400 } },
        { type: 'tileOne', id: 'chess' },
      ],
      three,
    );
    expect(win(state, 'chess').mode).toBe('tiled');
    expect(['home', 'chess', 'experience'].map((id) => shown(state, id))).toEqual(tileRects(3, W1440));
  });

  it('floats from the button at the remembered rectangle, else at the default size centred', () => {
    const two = open(['home', 'contact']);
    const first = run([{ type: 'float', id: 'contact' }], two);
    const { width, height } = getApp('contact').defaultSize;
    expect(shown(first, 'contact')).toEqual({
      x: Math.round((W1440.width - width) / 2),
      y: 16,
      width,
      height,
    });
    const placed = { x: 400, y: 200, width: 500, height: 300 };
    const again = run(
      [
        { type: 'move', id: 'contact', x: placed.x, y: placed.y },
        { type: 'resize', id: 'contact', width: placed.width, height: placed.height },
        { type: 'tileOne', id: 'contact' },
        { type: 'float', id: 'contact' },
      ],
      first,
    );
    expect(shown(again, 'contact')).toEqual(placed);
  });

  it('toggles between floating and tiled with Alt+T', () => {
    const two = open(['home', 'chess']);
    const floated = run([{ type: 'toggleFloat', id: 'chess' }], two);
    expect(win(floated, 'chess').mode).toBe('floating');
    const back = run([{ type: 'toggleFloat', id: 'chess' }], floated);
    expect(win(back, 'chess').mode).toBe('tiled');
    expect(shown(back, 'chess')).toEqual(tileRects(2, W1440)[1]);
  });

  it('tiles every window with "tile", and clears Maximise', () => {
    const state = run(
      [
        { type: 'float', id: 'chess' },
        { type: 'toggleMax', id: 'home' },
        { type: 'tile' },
      ],
      open(['home', 'chess', 'orbit']),
    );
    expect(state.windows.every((item) => item.mode === 'tiled' && !item.max)).toBe(true);
    expect(['home', 'chess', 'orbit'].map((id) => shown(state, id))).toEqual(tileRects(3, W1440));
  });

  it('moves a tile to the first or the last place', () => {
    const state = open(['home', 'chess', 'orbit']);
    const first = run([{ type: 'place', id: 'orbit', place: 'first' }], state);
    expect(first.windows.map((item) => item.id)).toEqual(['orbit', 'home', 'chess']);
    const last = run([{ type: 'place', id: 'orbit', place: 'last' }], first);
    expect(last.windows.map((item) => item.id)).toEqual(['home', 'chess', 'orbit']);
    expect(layout(first).placed.get('orbit')?.first).toBe(true);
  });
});

describe('move and resize', () => {
  it('swaps a tile with its neighbour in move mode', () => {
    const state = open(['home', 'chess', 'orbit']);
    const back = run([{ type: 'moveBy', id: 'chess', dx: -STEP, dy: 0 }], state);
    expect(back.windows.map((item) => item.id)).toEqual(['chess', 'home', 'orbit']);
    const on = run([{ type: 'moveBy', id: 'chess', dx: 0, dy: STEP }], state);
    expect(on.windows.map((item) => item.id)).toEqual(['home', 'orbit', 'chess']);
    // The last tile has nothing after it.
    expect(run([{ type: 'moveBy', id: 'orbit', dx: STEP, dy: 0 }], state)).toBe(state);
  });

  it('nudges a floating window by a step and keeps it inside the workspace', () => {
    const state = run(
      [{ type: 'float', id: 'contact', rect: { x: 300, y: 100, width: 480, height: 320 } }],
      open(['home', 'contact']),
    );
    const moved = run([{ type: 'moveBy', id: 'contact', dx: STEP, dy: STEP }], state);
    expect(shown(moved, 'contact')).toMatchObject({ x: 316, y: 116 });
    const far = run([{ type: 'move', id: 'contact', x: 5000, y: -50 }], state);
    expect(shown(far, 'contact')).toMatchObject({ x: W1440.width - MARGIN - 480, y: MARGIN });
  });

  it('floats a tile at its size on screen when it is resized, and stops content growing it', () => {
    const state = open(['home', 'chess']);
    const tile = shown(state, 'chess');
    const resized = run([{ type: 'resizeBy', id: 'chess', dw: -STEP, dh: -STEP }], state);
    expect(win(resized, 'chess').mode).toBe('floating');
    expect(win(resized, 'chess').sized).toBe(true);
    expect(shown(resized, 'chess')).toEqual({ ...tile, width: tile.width - STEP, height: tile.height - STEP });
  });

  it('never resizes below the minimum size of the app or past the workspace', () => {
    const state = run(
      [{ type: 'float', id: 'contact', rect: { x: 300, y: 100, width: 480, height: 320 } }],
      open(['home', 'contact']),
    );
    const small = run([{ type: 'resize', id: 'contact', width: 10, height: 10 }], state);
    expect(shown(small, 'contact')).toMatchObject(getApp('contact').minSize);
    const big = run([{ type: 'resize', id: 'contact', width: 5000, height: 5000 }], state);
    expect(shown(big, 'contact')).toEqual({
      x: 300,
      y: 100,
      width: W1440.width - MARGIN - 300,
      height: W1440.height - MARGIN - 100,
    });
  });
});

describe('maximise', () => {
  it('covers the workspace, keeps the tile order, and restores', () => {
    const state = open(['home', 'chess']);
    const max = run([{ type: 'toggleMax', id: 'home' }], state);
    expect(shown(max, 'home')).toEqual(fullRect(W1440));
    // The other tile stays where it was.
    expect(shown(max, 'chess')).toEqual(tileRects(2, W1440)[1]);
    const back = run([{ type: 'toggleMax', id: 'home' }], max);
    expect(shown(back, 'home')).toEqual(tileRects(2, W1440)[0]);
  });

  it('maximises and restores with place "max" and "restore"', () => {
    const state = open(['chess']);
    const max = run([{ type: 'place', id: 'chess', place: 'max' }], state);
    expect(win(max, 'chess').max).toBe(true);
    expect(run([{ type: 'place', id: 'chess', place: 'max' }], max)).toBe(max);
    expect(win(run([{ type: 'place', id: 'chess', place: 'restore' }], max), 'chess').max).toBe(false);
  });

  it('puts place, mode and order back with "setGeometry" (Esc in move mode)', () => {
    const state = open(['home', 'chess', 'orbit']);
    const origin = { mode: 'tiled' as const, max: false, index: 1 };
    const changed = run(
      [
        { type: 'moveBy', id: 'chess', dx: STEP, dy: 0 },
        { type: 'toggleMax', id: 'chess' },
      ],
      state,
    );
    expect(changed.windows.map((item) => item.id)).toEqual(['home', 'orbit', 'chess']);
    const back = run([{ type: 'setGeometry', id: 'chess', geometry: origin }], changed);
    expect(back.windows.map((item) => item.id)).toEqual(['home', 'chess', 'orbit']);
    expect(win(back, 'chess')).toMatchObject({ mode: 'tiled', max: false });
  });

  it('keeps the title, the arguments and the stacking order when the place is put back', () => {
    const state = run(
      [
        { type: 'open', appId: 'viewer', args: { sym: 'ORBIT' } },
        { type: 'setTitle', id: 'viewer', title: 'Orbit' },
      ],
      open(['home']),
    );
    const back = run(
      [{ type: 'setGeometry', id: 'viewer', geometry: { mode: 'tiled', max: false, index: 1 } }],
      state,
    );
    expect(win(back, 'viewer')).toMatchObject({ title: 'Orbit', args: { sym: 'ORBIT' }, z: win(state, 'viewer').z });
  });
});

describe('content that needs more room', () => {
  it('grows a floating window to fit its content, while there is room', () => {
    const state = run(
      [{ type: 'float', id: 'contact', rect: { x: 300, y: 100, width: 480, height: 320 } }],
      open(['home', 'contact']),
    );
    const grown = run([{ type: 'fit', id: 'contact', height: 500 }], state);
    expect(shown(grown, 'contact')).toEqual({ x: 300, y: 100, width: 480, height: 500 });
    // With no room below, it moves up. It never grows past the workspace.
    const tall = run([{ type: 'fit', id: 'contact', height: 5000 }], state);
    expect(shown(tall, 'contact')).toEqual({
      x: 300,
      y: MARGIN,
      width: 480,
      height: W1440.height - 2 * MARGIN,
    });
  });

  it('grows a window that is alone, up to the room above the dock', () => {
    const state = open(['contact']);
    const grown = run([{ type: 'fit', id: 'contact', height: 600 }], state);
    expect(shown(grown, 'contact').height).toBe(600);
    const tall = run([{ type: 'fit', id: 'contact', height: 5000 }], state);
    expect(shown(tall, 'contact').height).toBe(W1440.height - 32);
  });

  it('leaves tiles, maximised windows and windows the visitor sized alone', () => {
    const tiles = open(['home', 'contact']);
    expect(run([{ type: 'fit', id: 'contact', height: 900 }], tiles)).toBe(tiles);
    const sized = run([{ type: 'resizeBy', id: 'contact', dw: 0, dh: -STEP }], tiles);
    expect(run([{ type: 'fit', id: 'contact', height: 900 }], sized)).toBe(sized);
    const max = run([{ type: 'toggleMax', id: 'contact' }], open(['contact']));
    expect(run([{ type: 'fit', id: 'contact', height: 900 }], max)).toBe(max);
  });
});

describe('viewport', () => {
  it('pulls floating windows back inside when the workspace shrinks', () => {
    const state = run(
      [
        { type: 'float', id: 'contact', rect: { x: 900, y: 400, width: 480, height: 320 } },
        { type: 'viewport', size: W1024 },
      ],
      open(['home', 'contact']),
    );
    const rect = shown(state, 'contact');
    expect(rect.x + rect.width).toBeLessThanOrEqual(W1024.width - MARGIN);
    expect(rect.y + rect.height).toBeLessThanOrEqual(W1024.height - MARGIN);
  });

  it('follows the workspace with the tiles', () => {
    const state = run([{ type: 'viewport', size: W1024 }], open(['home', 'chess']));
    expect(shown(state, 'chess')).toEqual(tileRects(2, W1024)[1]);
  });

  it('keeps the same window list when nothing has to move', () => {
    const state = open(['home', 'chess']);
    const next = run([{ type: 'viewport', size: { width: 1400, height: 780 } }], state);
    expect(next.windows).toBe(state.windows);
  });

  it('ignores an empty measurement', () => {
    const state = open(['chess']);
    expect(run([{ type: 'viewport', size: { width: 0, height: 0 } }], state)).toBe(state);
  });
});

describe('titles', () => {
  it('lets an app change the title of its window', () => {
    const state = run([{ type: 'setTitle', id: 'chess', title: 'Chess: your move' }], open(['chess']));
    expect(win(state, 'chess').title).toBe('Chess: your move');
  });
});

describe('clampRect', () => {
  it('rounds to whole pixels', () => {
    expect(clampRect({ x: 10.4, y: 20.6, width: 400.5, height: 300.2 }, { width: 100, height: 100 }, W1440)).toEqual({
      x: 10,
      y: 21,
      width: 401,
      height: 300,
    });
  });
});
