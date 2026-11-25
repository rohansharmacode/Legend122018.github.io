/*
 * The layout at load: the default from the design spec, or the one saved for this tab.
 * Pure functions, so they are easy to test. Shell.tsx does the reading and writing.
 */
import { getApp } from '../registry';
import { isAppId, type AppArgs, type Size } from '../types';
import {
  clampRect,
  emptyState,
  wmReducer,
  type Rect,
  type Snap,
  type Win,
  type WmState,
} from './wm';

/** sessionStorage key for the saved layout. A new visit starts on the first screen. */
export const LAYOUT_KEY = 'os-layout';
/** Layouts saved before the one-window first screen (versions 1 and 2) are dropped. */
const LAYOUT_VERSION = 3;

/**
 * Height taken by the status bar (36px) and by the dock row (64px and two gaps of 8px).
 * shell.css uses the same values.
 */
const BARS_HEIGHT = 36 + 80;

/** A first guess at the workspace size, before the element is measured. */
export function estimateWorkspace(page: Size): Size {
  return {
    width: Math.max(320, page.width),
    height: Math.max(240, page.height - BARS_HEIGHT),
  };
}

/**
 * The first screen: the Summary alone. On a workspace 960 pixels wide or more it floats in
 * the middle, clear of the desktop icons (see startRect in wm.ts). A narrower one gets it
 * maximised. The Console and the rest wait in the dock.
 */
export function defaultLayout(viewport: Size): WmState {
  return wmReducer(emptyState(viewport), { type: 'reset' });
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
