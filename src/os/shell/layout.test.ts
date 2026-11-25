import { describe, expect, it } from 'vitest';
import {
  defaultLayout,
  estimateWorkspace,
  railWidth,
  restoreLayout,
  serialiseLayout,
} from './layout';
import { MARGIN, displayRect, findWindow, topWindow, wmReducer, type Rect, type WmState } from './wm';

function shown(state: WmState, id: string): Rect {
  const win = findWindow(state, id);
  if (!win) {
    throw new Error(`No window "${id}".`);
  }
  return displayRect(win, state.viewport);
}

describe('workspace estimate', () => {
  it('uses the rail widths from the spec', () => {
    expect(railWidth(1440)).toBe(296);
    expect(railWidth(1280)).toBe(296);
    expect(railWidth(1024)).toBe(176);
    expect(railWidth(959)).toBe(0);
  });

  it('takes the rail and the three bars off the page size', () => {
    expect(estimateWorkspace({ width: 1440, height: 900 })).toEqual({ width: 1144, height: 792 });
    expect(estimateWorkspace({ width: 1024, height: 768 })).toEqual({ width: 848, height: 660 });
  });
});

describe('default layout', () => {
  it('tiles three windows on a wide desk, with the Tear Sheet focused', () => {
    const state = defaultLayout(estimateWorkspace({ width: 1440, height: 900 }));
    expect(state.windows.map((win) => win.id)).toEqual(['home', 'results', 'orderbook']);
    expect(topWindow(state)?.id).toBe('home');

    const home = shown(state, 'home');
    const results = shown(state, 'results');
    const orderbook = shown(state, 'orderbook');
    // The Tear Sheet fills the left column from top to bottom.
    expect(home).toMatchObject({ x: MARGIN, y: MARGIN, height: 776 });
    // The other two share the right column, with one gutter between every pair.
    expect(results.x).toBe(home.x + home.width + MARGIN);
    expect(orderbook.x).toBe(results.x);
    expect(orderbook.y).toBe(results.y + results.height + MARGIN);
    expect(results.x + results.width).toBe(1144 - MARGIN);
    expect(orderbook.y + orderbook.height).toBe(792 - MARGIN);
    expect(results.height).toBe(380);
    expect(orderbook.height).toBe(388);
  });

  it('keeps the tiles apart on a 1280 by 720 screen', () => {
    const state = defaultLayout(estimateWorkspace({ width: 1280, height: 720 }));
    const home = shown(state, 'home');
    const results = shown(state, 'results');
    const orderbook = shown(state, 'orderbook');
    expect(results.x).toBeGreaterThanOrEqual(home.x + home.width + MARGIN);
    expect(orderbook.x).toBe(results.x);
    expect(orderbook.y).toBeGreaterThanOrEqual(results.y + results.height + MARGIN);
  });

  it('opens the Tear Sheet alone and maximised on a narrow desk', () => {
    const state = defaultLayout(estimateWorkspace({ width: 1024, height: 768 }));
    expect(state.windows.map((win) => win.id)).toEqual(['home']);
    expect(findWindow(state, 'home')?.snap).toBe('max');
    expect(shown(state, 'home')).toEqual({ x: 8, y: 8, width: 832, height: 644 });
  });
});

describe('saved layout', () => {
  const viewport = { width: 1144, height: 792 };

  it('round trips positions, snaps, stacking order and arguments', () => {
    let state = defaultLayout(viewport);
    state = wmReducer(state, { type: 'open', appId: 'viewer', args: { sym: 'ORBIT' } });
    state = wmReducer(state, { type: 'move', id: 'viewer', x: 300, y: 90 });
    state = wmReducer(state, { type: 'snap', id: 'results', snap: 'left' });
    state = wmReducer(state, { type: 'focus', id: 'orderbook' });

    const restored = restoreLayout(serialiseLayout(state), viewport);
    expect(restored).not.toBeNull();
    expect(restored?.windows.map((win) => win.id)).toEqual(state.windows.map((win) => win.id));
    for (const win of state.windows) {
      const twin = restored && findWindow(restored, win.id);
      expect(twin).toMatchObject({ rect: win.rect, snap: win.snap, title: win.title });
      expect(twin?.args).toEqual(win.args);
    }
    expect(restored && topWindow(restored)?.id).toBe('orderbook');
    // Stacking numbers start again from 1.
    expect(restored?.windows.map((win) => win.z).sort()).toEqual([1, 2, 3, 4]);
    expect(restored?.nextZ).toBe(5);
  });

  it('clamps saved windows into a smaller workspace', () => {
    let state = defaultLayout(viewport);
    state = wmReducer(state, { type: 'open', appId: 'contact' });
    state = wmReducer(state, { type: 'move', id: 'contact', x: 600, y: 300 });
    const small = { width: 700, height: 500 };
    const restored = restoreLayout(serialiseLayout(state), small);
    const rect = restored && findWindow(restored, 'contact')?.rect;
    expect(rect).toBeTruthy();
    if (rect) {
      expect(rect.x + rect.width).toBeLessThanOrEqual(small.width - MARGIN);
      expect(rect.y + rect.height).toBeLessThanOrEqual(small.height - MARGIN);
    }
  });

  it('gives null for missing, broken or empty data', () => {
    expect(restoreLayout(null, viewport)).toBeNull();
    expect(restoreLayout('', viewport)).toBeNull();
    expect(restoreLayout('{not json', viewport)).toBeNull();
    expect(restoreLayout('[]', viewport)).toBeNull();
    expect(restoreLayout(JSON.stringify({ v: 2, windows: [] }), viewport)).toBeNull();
    expect(restoreLayout(JSON.stringify({ v: 1, windows: [] }), viewport)).toBeNull();
  });

  it('drops entries it does not trust and keeps the good ones', () => {
    const rect = { x: 20, y: 20, width: 500, height: 400 };
    const raw = JSON.stringify({
      v: 1,
      windows: [
        { appId: 'unknown', rect, snap: 'none', z: 1 },
        { appId: 'chess', rect: { ...rect, width: 'wide' }, snap: 'none', z: 2 },
        { appId: 'orbit', rect, snap: 'sideways', z: 3 },
        { appId: 'contact', rect, snap: 'none', z: null },
        { appId: 'terminal', rect, snap: 'left', z: 9, args: { ok: 'yes', bad: 4 } },
        { appId: 'terminal', rect, snap: 'none', z: 10 },
        'nonsense',
      ],
    });
    const restored = restoreLayout(raw, viewport);
    expect(restored?.windows).toHaveLength(1);
    expect(restored?.windows[0]).toMatchObject({
      id: 'terminal',
      snap: 'left',
      z: 1,
      args: { ok: 'yes' },
    });
  });
});
