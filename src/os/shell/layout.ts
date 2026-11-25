/*
 * The layout at load: the default from the design spec, or the one saved in localStorage.
 * Pure functions, so they are easy to test. Shell.tsx does the reading and writing.
 */
import { getApp } from '../registry';
import { isAppId, type AppArgs, type Size } from '../types';
import { MARGIN, clampRect, emptyState, wmReducer, type Rect, type Snap, type Win, type WmState } from './wm';

/** localStorage key for the saved layout. */
export const LAYOUT_KEY = 'os-layout';

/** Heights of the status bar, the command line and the key bar. shell.css uses the same values. */
const BARS_HEIGHT = 36 + 40 + 32;
/** A workspace at least this wide gets the tiled layout of three windows. */
const TILE_MIN_WIDTH = 960;

/** Width of the watchlist rail for a page width. shell.css uses the same steps. */
export function railWidth(pageWidth: number): number {
  if (pageWidth < 960) {
    return 0;
  }
  return pageWidth < 1280 ? 176 : 296;
}

/** A first guess at the workspace size, before the element is measured. */
export function estimateWorkspace(page: Size): Size {
  return {
    width: Math.max(320, page.width - railWidth(page.width)),
    height: Math.max(240, page.height - BARS_HEIGHT),
  };
}

/**
 * The default layout. A wide workspace gets the Tear Sheet on the left with the results
 * and the order book stacked on the right. A narrow one gets the Tear Sheet alone, maximised.
 * The Tear Sheet has the focus in both.
 */
export function defaultLayout(viewport: Size): WmState {
  if (viewport.width < TILE_MIN_WIDTH) {
    const opened = wmReducer(emptyState(viewport), { type: 'open', appId: 'home' });
    return wmReducer(opened, { type: 'snap', id: 'home', snap: 'max' });
  }
  // Proportions from the spec: 640 and 488 wide, 380 and 388 high.
  // On a small desk the right column and its lower window get their minimum size first,
  // so the tiles do not overlap.
  const upper = getApp('results').minSize;
  const lower = getApp('orderbook').minSize;
  const innerWidth = viewport.width - 3 * MARGIN;
  const innerHeight = viewport.height - 3 * MARGIN;
  const rightWidth = Math.max(
    innerWidth - Math.round((innerWidth * 640) / 1128),
    upper.width,
    lower.width,
  );
  const leftWidth = innerWidth - rightWidth;
  const lowerHeight = Math.max(innerHeight - Math.round((innerHeight * 380) / 768), lower.height);
  const topHeight = innerHeight - lowerHeight;
  const rightX = 2 * MARGIN + leftWidth;
  const tiles: [Win['appId'], Rect][] = [
    ['results', { x: rightX, y: MARGIN, width: innerWidth - leftWidth, height: topHeight }],
    [
      'orderbook',
      {
        x: rightX,
        y: 2 * MARGIN + topHeight,
        width: innerWidth - leftWidth,
        height: innerHeight - topHeight,
      },
    ],
    ['home', { x: MARGIN, y: MARGIN, width: leftWidth, height: viewport.height - 2 * MARGIN }],
  ];
  const windows = tiles.map(([appId, rect], index): Win => {
    const app = getApp(appId);
    return {
      id: appId,
      appId,
      title: app.title,
      rect: clampRect(rect, app.minSize, viewport),
      snap: 'none',
      z: index + 1,
    };
  });
  // Tab order follows the reading order: the Tear Sheet first.
  windows.unshift(...windows.splice(2, 1));
  return { windows, viewport, nextZ: windows.length + 1 };
}

interface StoredWindow {
  appId: string;
  rect: Rect;
  snap: Snap;
  z: number;
  args?: AppArgs;
}

export function serialiseLayout(state: WmState): string {
  const windows: StoredWindow[] = state.windows.map((win) => ({
    appId: win.appId,
    rect: win.rect,
    snap: win.snap,
    z: win.z,
    ...(win.args ? { args: win.args } : {}),
  }));
  return JSON.stringify({ v: 1, windows });
}

const SNAPS: readonly string[] = ['none', 'left', 'right', 'max'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readRect(value: unknown): Rect | null {
  if (!isRecord(value)) {
    return null;
  }
  const { x, y, width, height } = value;
  const numbers = [x, y, width, height];
  if (!numbers.every((item) => typeof item === 'number' && Number.isFinite(item))) {
    return null;
  }
  return { x: x as number, y: y as number, width: width as number, height: height as number };
}

function readArgs(value: unknown): AppArgs | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const args: AppArgs = {};
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === 'string') {
      args[key] = item;
    }
  }
  return Object.keys(args).length > 0 ? args : undefined;
}

/**
 * Read a saved layout. Stored text is untrusted: anything odd is dropped.
 * Gives null when there is nothing usable, so the caller falls back to the default.
 */
export function restoreLayout(raw: string | null | undefined, viewport: Size): WmState | null {
  if (!raw) {
    return null;
  }
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(data) || data.v !== 1 || !Array.isArray(data.windows)) {
    return null;
  }
  const windows: Win[] = [];
  for (const item of data.windows as unknown[]) {
    if (!isRecord(item)) {
      continue;
    }
    const { appId, snap, z } = item;
    const rect = readRect(item.rect);
    if (typeof appId !== 'string' || !isAppId(appId) || !rect) {
      continue;
    }
    if (typeof snap !== 'string' || !SNAPS.includes(snap)) {
      continue;
    }
    if (typeof z !== 'number' || !Number.isFinite(z) || windows.some((win) => win.id === appId)) {
      continue;
    }
    const app = getApp(appId);
    const args = readArgs(item.args);
    windows.push({
      id: appId,
      appId,
      title: app.title,
      rect: clampRect(rect, app.minSize, viewport),
      snap: snap as Snap,
      z,
      ...(args ? { args } : {}),
    });
  }
  if (windows.length === 0) {
    return null;
  }
  // Renumber the stacking order from 1, so the numbers never grow without limit.
  const order = [...windows].sort((a, b) => a.z - b.z).map((win) => win.id);
  return {
    windows: windows.map((win) => ({ ...win, z: order.indexOf(win.id) + 1 })),
    viewport,
    nextZ: windows.length + 1,
  };
}
