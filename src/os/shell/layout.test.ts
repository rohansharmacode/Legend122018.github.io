import { describe, expect, it } from 'vitest';
import { defaultLayout, estimateWorkspace, restoreLayout, serialiseLayout } from './layout';
import { MARGIN, displayRect, findWindow, topWindow, wmReducer, type Rect, type WmState } from './wm';

function shown(state: WmState, id: string): Rect {
  const win = findWindow(state, id);
  if (!win) {
    throw new Error(`No window "${id}".`);
  }
  return displayRect(win, state.viewport);
}

describe('workspace estimate', () => {
  it('takes the status bar and the dock row off the page height, and keeps the width', () => {
    expect(estimateWorkspace({ width: 1440, height: 900 })).toEqual({ width: 1440, height: 784 });
    expect(estimateWorkspace({ width: 1024, height: 768 })).toEqual({ width: 1024, height: 652 });
  });

  it('never goes below a small floor', () => {
    expect(estimateWorkspace({ width: 100, height: 100 })).toEqual({ width: 320, height: 240 });
  });
});

describe('default layout', () => {
  it('opens the Summary alone, in the middle, with the sizes of Appendix C', () => {
    const cases: [number, number, Rect][] = [
      [1440, 900, { x: 220, y: 16, width: 1000, height: 752 }],
      [1440, 780, { x: 220, y: 16, width: 1000, height: 632 }],
      [1280, 800, { x: 140, y: 16, width: 1000, height: 652 }],
      [1024, 768, { x: 124, y: 16, width: 884, height: 620 }],
      [1920, 1080, { x: 460, y: 16, width: 1000, height: 932 }],
    ];
    for (const [width, height, rect] of cases) {
      const state = defaultLayout(estimateWorkspace({ width, height }));
      const label = `${width}x${height}`;
      expect(state.windows.map((win) => win.id), label).toEqual(['home']);
      expect(findWindow(state, 'home')?.snap, label).toBe('none');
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

  it('opens the Summary alone and maximised on a narrow desk', () => {
    const state = defaultLayout(estimateWorkspace({ width: 900, height: 768 }));
    expect(state.windows.map((win) => win.id)).toEqual(['home']);
    expect(findWindow(state, 'home')?.snap).toBe('max');
    expect(shown(state, 'home')).toEqual({ x: 8, y: 8, width: 884, height: 636 });
  });
});

describe('saved layout', () => {
  const viewport = { width: 1144, height: 792 };

  it('round trips positions, snaps, stacking order and arguments', () => {
    let state = defaultLayout(viewport);
    state = wmReducer(state, { type: 'open', appId: 'viewer', args: { sym: 'ORBIT' } });
    state = wmReducer(state, { type: 'move', id: 'viewer', x: 300, y: 90 });
    state = wmReducer(state, { type: 'open', appId: 'terminal' });
    state = wmReducer(state, { type: 'snap', id: 'home', snap: 'left' });
    state = wmReducer(state, { type: 'focus', id: 'terminal' });

    const restored = restoreLayout(serialiseLayout(state), viewport);
    expect(restored).not.toBeNull();
    expect(restored?.windows.map((win) => win.id)).toEqual(state.windows.map((win) => win.id));
    for (const win of state.windows) {
      const twin = restored && findWindow(restored, win.id);
      expect(twin).toMatchObject({ rect: win.rect, snap: win.snap, title: win.title });
      expect(twin?.args).toEqual(win.args);
    }
    expect(restored && topWindow(restored)?.id).toBe('terminal');
    // Stacking numbers start again from 1.
    expect(restored?.windows.map((win) => win.z).sort()).toEqual([1, 2, 3]);
    expect(restored?.nextZ).toBe(4);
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
    expect(restoreLayout(JSON.stringify({ v: 3, windows: [] }), viewport)).toBeNull();
    // Versions 1 and 2 are the older first screens. They are dropped, so the new one shows.
    const rect = { x: 20, y: 20, width: 500, height: 400 };
    for (const v of [1, 2]) {
      const old = { v, windows: [{ appId: 'chess', rect, snap: 'none', z: 1 }] };
      expect(restoreLayout(JSON.stringify(old), viewport)).toBeNull();
    }
    const current = { v: 3, windows: [{ appId: 'chess', rect, snap: 'none', z: 1 }] };
    expect(restoreLayout(JSON.stringify(current), viewport)?.windows).toHaveLength(1);
  });

  it('drops entries it does not trust and keeps the good ones', () => {
    const rect = { x: 20, y: 20, width: 500, height: 400 };
    const raw = JSON.stringify({
      v: 3,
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
