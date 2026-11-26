import { describe, expect, it } from 'vitest';
import {
  LAYOUT_VERSION,
  defaultLayout,
  estimateWorkspace,
  restoreLayout,
  serialiseLayout,
} from './layout';
import { MARGIN, displayRect, findWindow, fullRect, topWindow, wmReducer, type Rect, type WmState } from './wm';

function shown(state: WmState, id: string): Rect {
  const win = findWindow(state, id);
  if (!win) {
    throw new Error(`No window "${id}".`);
  }
  return displayRect(win, state);
}

describe('workspace estimate', () => {
  it('takes the 32px status bar and the 80px dock row off the page height, and keeps the width', () => {
    expect(estimateWorkspace({ width: 1440, height: 900 })).toEqual({ width: 1440, height: 788 });
    expect(estimateWorkspace({ width: 1280, height: 800 })).toEqual({ width: 1280, height: 688 });
    expect(estimateWorkspace({ width: 1024, height: 768 })).toEqual({ width: 1024, height: 656 });
  });

  it('never goes below a small floor', () => {
    expect(estimateWorkspace({ width: 100, height: 100 })).toEqual({ width: 320, height: 240 });
  });
});

describe('default layout', () => {
  it('opens the Summary alone, in the middle, with the sizes of section 4', () => {
    const cases: [number, number, Rect][] = [
      [1440, 900, { x: 220, y: 16, width: 1000, height: 756 }],
      [1440, 780, { x: 220, y: 16, width: 1000, height: 636 }],
      [1280, 800, { x: 140, y: 16, width: 1000, height: 656 }],
      [1024, 768, { x: 124, y: 16, width: 884, height: 624 }],
      [1920, 1080, { x: 460, y: 16, width: 1000, height: 936 }],
    ];
    for (const [width, height, rect] of cases) {
      const state = defaultLayout(estimateWorkspace({ width, height }));
      const label = `${width}x${height}`;
      expect(state.windows.map((win) => win.id), label).toEqual(['home']);
      expect(findWindow(state, 'home'), label).toMatchObject({ mode: 'tiled', max: false });
      expect(topWindow(state)?.id, label).toBe('home');
      expect(shown(state, 'home'), label).toEqual(rect);
    }
  });

  it('keeps the Summary clear of the icons and inside the desk at other sizes', () => {
    for (const page of [
      { width: 960, height: 600 },
      { width: 1366, height: 768 },
      { width: 2560, height: 1440 },
    ]) {
      const viewport = estimateWorkspace(page);
      const home = shown(defaultLayout(viewport), 'home');
      const label = `${page.width}x${page.height}`;
      expect(home.x, label).toBeGreaterThanOrEqual(124);
      expect(home.x + home.width, label).toBeLessThanOrEqual(viewport.width - MARGIN);
      expect(home.y + home.height, label).toBeLessThanOrEqual(viewport.height - MARGIN);
    }
  });

  it('opens the Summary alone across the whole workspace on a narrow desk', () => {
    const viewport = estimateWorkspace({ width: 900, height: 768 });
    const state = defaultLayout(viewport);
    expect(state.windows.map((win) => win.id)).toEqual(['home']);
    expect(shown(state, 'home')).toEqual(fullRect(viewport));
    expect(shown(state, 'home')).toEqual({ x: 10, y: 10, width: 880, height: 636 });
  });
});

describe('saved layout', () => {
  const viewport = { width: 1144, height: 792 };

  it('is version 4, so layouts from before the tiling desk are dropped', () => {
    expect(LAYOUT_VERSION).toBe(4);
    expect(JSON.parse(serialiseLayout(defaultLayout(viewport))).v).toBe(4);
  });

  it('round trips the order, modes, rectangles, stacking order and arguments', () => {
    let state = defaultLayout(viewport);
    state = wmReducer(state, { type: 'open', appId: 'viewer', args: { sym: 'ORBIT' } });
    state = wmReducer(state, { type: 'move', id: 'viewer', x: 300, y: 90 });
    state = wmReducer(state, { type: 'open', appId: 'terminal' });
    state = wmReducer(state, { type: 'toggleMax', id: 'home' });
    state = wmReducer(state, { type: 'focus', id: 'terminal' });

    const restored = restoreLayout(serialiseLayout(state), viewport);
    expect(restored).not.toBeNull();
    expect(restored?.windows.map((win) => win.id)).toEqual(state.windows.map((win) => win.id));
    for (const win of state.windows) {
      const twin = restored && findWindow(restored, win.id);
      expect(twin).toMatchObject({ mode: win.mode, max: win.max, title: win.title });
      expect(twin?.float).toEqual(win.float);
      expect(twin?.args).toEqual(win.args);
      expect(restored && shown(restored, win.id)).toEqual(shown(state, win.id));
    }
    expect(restored && topWindow(restored)?.id).toBe('terminal');
    // Stacking numbers start again from 1.
    expect(restored?.windows.map((win) => win.z).sort()).toEqual([1, 2, 3]);
    expect(restored?.nextZ).toBe(4);
  });

  it('clamps saved floating windows into a smaller workspace', () => {
    let state = defaultLayout(viewport);
    state = wmReducer(state, { type: 'open', appId: 'contact' });
    state = wmReducer(state, { type: 'move', id: 'contact', x: 600, y: 300 });
    const small = { width: 700, height: 500 };
    const restored = restoreLayout(serialiseLayout(state), small);
    const rect = restored && findWindow(restored, 'contact')?.float;
    expect(rect).toBeTruthy();
    if (rect) {
      expect(rect.x + rect.width).toBeLessThanOrEqual(small.width - MARGIN);
      expect(rect.y + rect.height).toBeLessThanOrEqual(small.height - MARGIN);
    }
  });

  it('gives null for missing, broken, empty or older data', () => {
    expect(restoreLayout(null, viewport)).toBeNull();
    expect(restoreLayout('', viewport)).toBeNull();
    expect(restoreLayout('{not json', viewport)).toBeNull();
    expect(restoreLayout('[]', viewport)).toBeNull();
    expect(restoreLayout(JSON.stringify({ v: 4, windows: [] }), viewport)).toBeNull();
    // Versions 1 to 3 are the older desks. They are dropped, so the new arrangement shows.
    const rect = { x: 20, y: 20, width: 500, height: 400 };
    for (const v of [1, 2, 3]) {
      const old = { v, windows: [{ appId: 'chess', rect, snap: 'none', z: 1 }] };
      expect(restoreLayout(JSON.stringify(old), viewport)).toBeNull();
    }
    const current = { v: 4, windows: [{ appId: 'chess', mode: 'tiled', max: false, z: 1 }] };
    expect(restoreLayout(JSON.stringify(current), viewport)?.windows).toHaveLength(1);
  });

  it('drops entries it does not trust and keeps the good ones', () => {
    const rect = { x: 20, y: 20, width: 500, height: 400 };
    const raw = JSON.stringify({
      v: 4,
      windows: [
        { appId: 'unknown', mode: 'tiled', max: false, z: 1 },
        { appId: 'chess', mode: 'floating', max: false, float: { ...rect, width: 'wide' }, z: 2 },
        { appId: 'orbit', mode: 'sideways', max: false, z: 3 },
        { appId: 'contact', mode: 'tiled', max: false, z: null },
        { appId: 'files', mode: 'floating', max: false, z: 4 },
        { appId: 'results', mode: 'tiled', max: 'yes', z: 5 },
        { appId: 'terminal', mode: 'floating', max: false, float: rect, z: 9, args: { ok: 'yes', bad: 4 } },
        { appId: 'terminal', mode: 'tiled', max: false, z: 10 },
        'nonsense',
      ],
    });
    const restored = restoreLayout(raw, viewport);
    expect(restored?.windows).toHaveLength(1);
    expect(restored?.windows[0]).toMatchObject({
      id: 'terminal',
      mode: 'floating',
      float: rect,
      z: 1,
      args: { ok: 'yes' },
    });
  });
});
