/*
 * The layout at load: the default from the design spec, or the one saved in localStorage.
 * Pure functions, so they are easy to test. Shell.tsx does the reading and writing.
 */
import { getApp } from '../registry';
import { isAppId, type AppArgs, type Size } from '../types';
import {
  FLOAT_MIN_WIDTH,
  MARGIN,
  clampRect,
  emptyState,
  wmReducer,
  type Rect,
  type Snap,
  type Win,
  type WmState,
} from './wm';

/** localStorage key for the saved layout. */
export const LAYOUT_KEY = 'os-layout';
/** Layouts saved by the tiled desk (version 1) are dropped, so everyone meets the new first screen. */
const LAYOUT_VERSION = 2;

/**
 * Height taken by the status bar (36px) and by the dock with its gaps (56px and two of 8px).
 * shell.css uses the same values.
 */
const BARS_HEIGHT = 36 + 72;
/** From this width the first screen uses the wider gaps of the 1440px drawing. */
const WIDE_WIDTH = 1280;

/** A first guess at the workspace size, before the element is measured. */
export function estimateWorkspace(page: Size): Size {
  return {
    width: Math.max(320, page.width),
    height: Math.max(240, page.height - BARS_HEIGHT),
  };
}

/**
 * The first screen. A wide workspace gets two floating windows: the Console on the left,
 * clear of the desktop icons, and the Tear Sheet beside it. A narrow one gets the
 * Tear Sheet alone, maximised. The Tear Sheet has the focus in both.
 *
 * The sizes come from the retro addendum. In workspace pixels:
 *   1440 by 792 (a 1440x900 page): Console 120,20 556x520. Tear Sheet 692,20 636x752.
 *   1024 by 660 (a 1024x768 page): Console 112,16 400x452. Tear Sheet 524,16 488x636.
 */
export function defaultLayout(viewport: Size): WmState {
  if (viewport.width < FLOAT_MIN_WIDTH) {
    const opened = wmReducer(emptyState(viewport), { type: 'open', appId: 'home' });
    return wmReducer(opened, { type: 'snap', id: 'home', snap: 'max' });
  }
  const wide = viewport.width >= WIDE_WIDTH;
  const left = wide ? 120 : 112;
  const top = wide ? 20 : 16;
  const gap = wide ? 16 : 12;
  const room = viewport.width - left - gap - 12;
  const sheetWidth = Math.min(636, Math.round(room * 0.55));
  const consoleWidth = Math.min(556, room - sheetWidth);
  const sheetHeight = Math.min(752, viewport.height - top - MARGIN);
  const consoleHeight = Math.min(520, Math.round(sheetHeight * 0.71));
  // In reading order, which is also the Tab order. The Tear Sheet is on top.
  const frames: [Win['appId'], Rect][] = [
    ['terminal', { x: left, y: top, width: consoleWidth, height: consoleHeight }],
    ['home', { x: left + consoleWidth + gap, y: top, width: sheetWidth, height: sheetHeight }],
  ];
  const windows = frames.map(([appId, rect], index): Win => {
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
  return JSON.stringify({ v: LAYOUT_VERSION, windows });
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
  if (!isRecord(data) || data.v !== LAYOUT_VERSION || !Array.isArray(data.windows)) {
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
