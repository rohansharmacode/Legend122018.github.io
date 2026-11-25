/*
 * The window manager: plain data and one reducer. No DOM access here.
 *
 * One window per app, so the window id is the app id.
 * Positions are in CSS pixels inside the workspace (the area between the bars).
 * A window keeps its free rectangle while it is snapped, so "Restore" can return to it.
 * A closed window leaves its place and snap behind, so it comes back where it was.
 */
import { getApp } from '../registry';
import type { AppArgs, AppId, Size } from '../types';

/** Gap between a window and the edge of the workspace, and between tiled windows. */
export const MARGIN = 8;
/** Distance of one arrow key press in move mode or resize mode. */
export const STEP = 16;
/** Offset between windows that open one after another. */
const CASCADE = 24;
/** The offset repeats after this many windows. */
const CASCADE_STEPS = 4;
/** Gap above a new window, and above the Summary at the start. */
const TOP = 16;
/** A workspace at least this wide floats its windows beside the desktop icons. */
export const FLOAT_MIN_WIDTH = 960;
/** On such a workspace no window starts left of this, so the desktop icons stay clear. */
export const ICONS_CLEAR = 124;
/** The app on the first screen. Reset desk brings it back. */
export const START_APP = 'home';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Snap = 'none' | 'left' | 'right' | 'max';

export interface Win {
  id: string;
  appId: AppId;
  title: string;
  args?: AppArgs;
  /** The free rectangle. Used when snap is "none". */
  rect: Rect;
  snap: Snap;
  /** Stacking order. The highest number is on top and has the focus. */
  z: number;
}

/** Where a closed window was, so it opens there again. */
export interface Remembered {
  rect: Rect;
  snap: Snap;
}

export interface WmState {
  /** In the order the windows were opened. This is also the Tab order. */
  windows: Win[];
  /** Size of the workspace. */
  viewport: Size;
  nextZ: number;
  /** Place and snap of closed windows, by app id. */
  remembered?: Readonly<Record<string, Remembered>>;
}

export type WmAction =
  | { type: 'open'; appId: AppId; args?: AppArgs | undefined }
  | { type: 'close'; id: string }
  | { type: 'focus'; id: string }
  | { type: 'cycle'; dir: 1 | -1 }
  | { type: 'move'; id: string; x: number; y: number }
  | { type: 'moveBy'; id: string; dx: number; dy: number }
  | { type: 'resize'; id: string; width: number; height: number }
  | { type: 'resizeBy'; id: string; dw: number; dh: number }
  | { type: 'snap'; id: string; snap: Snap }
  | { type: 'toggleMax'; id: string }
  | { type: 'setTitle'; id: string; title: string }
  | { type: 'setGeometry'; id: string; rect: Rect; snap: Snap }
  | { type: 'tile' }
  /** Close every window, forget their places and open the Summary at its start. */
  | { type: 'reset' }
  | { type: 'viewport'; size: Size };

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), Math.max(low, high));
}

/** Keep a free rectangle inside the workspace and no smaller than the app allows. */
export function clampRect(rect: Rect, min: Size, viewport: Size): Rect {
  const width = Math.round(clamp(rect.width, min.width, viewport.width - 2 * MARGIN));
  const height = Math.round(clamp(rect.height, min.height, viewport.height - 2 * MARGIN));
  return {
    x: Math.round(clamp(rect.x, MARGIN, viewport.width - MARGIN - width)),
    y: Math.round(clamp(rect.y, MARGIN, viewport.height - MARGIN - height)),
    width,
    height,
  };
}

function sameRect(a: Rect, b: Rect): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

/** Where a window is drawn: its snapped place, or its free rectangle. */
export function displayRect(win: Win, viewport: Size): Rect {
  const min = getApp(win.appId).minSize;
  const fullWidth = Math.max(min.width, viewport.width - 2 * MARGIN);
  const fullHeight = Math.max(min.height, viewport.height - 2 * MARGIN);
  const half = Math.floor((viewport.width - 3 * MARGIN) / 2);
  switch (win.snap) {
    case 'max':
      return { x: MARGIN, y: MARGIN, width: fullWidth, height: fullHeight };
    case 'left':
      return { x: MARGIN, y: MARGIN, width: Math.max(min.width, half), height: fullHeight };
    case 'right': {
      const x = 2 * MARGIN + half;
      const width = Math.max(min.width, viewport.width - MARGIN - x);
      return { x: Math.max(MARGIN, viewport.width - MARGIN - width), y: MARGIN, width, height: fullHeight };
    }
    default:
      return clampRect(win.rect, min, viewport);
  }
}

/** The focused window: the one on top. */
export function topWindow(state: WmState): Win | undefined {
  let top: Win | undefined;
  for (const win of state.windows) {
    if (!top || win.z > top.z) {
      top = win;
    }
  }
  return top;
}

export function findWindow(state: WmState, id: string): Win | undefined {
  return state.windows.find((win) => win.id === id);
}

export function emptyState(viewport: Size): WmState {
  return { windows: [], viewport, nextZ: 1 };
}

/**
 * The Summary's place on the first screen, for a workspace W wide and H high (W 960 or more):
 * x = max(124, round(W / 2 - 500)), y = 16, width = min(1000, W - 140), height = H - 32.
 *   1440 by 784 (a 1440x900 page): 220, 16, 1000 by 752.
 *   1024 by 652 (a 1024x768 page): 124, 16, 884 by 620.
 */
export function startRect(viewport: Size): Rect {
  const { width, height } = viewport;
  return {
    x: Math.max(ICONS_CLEAR, Math.round(width / 2 - 500)),
    y: TOP,
    width: Math.min(1000, width - 140),
    height: height - 2 * TOP,
  };
}

/** The first screen: the Summary alone. On a narrow workspace it fills the screen. */
function startState(viewport: Size): WmState {
  const app = getApp(START_APP);
  const narrow = viewport.width < FLOAT_MIN_WIDTH;
  const rect = narrow ? newRect(emptyState(viewport), START_APP) : startRect(viewport);
  const win: Win = {
    id: app.id,
    appId: app.id,
    title: app.title,
    rect: clampRect(rect, app.minSize, viewport),
    snap: narrow ? 'max' : 'none',
    z: 1,
  };
  return { windows: [win], viewport, nextZ: 2, remembered: {} };
}

/**
 * Where a window opens when nothing is remembered for it: centred, 16 pixels from the top,
 * stepped by 24 pixels for each window already open (four steps, then round again).
 * A window taller than the room left under that step opens as tall as the room, so it
 * reaches 16 pixels above the dock and keeps its step.
 */
function newRect(state: WmState, appId: AppId): Rect {
  const app = getApp(appId);
  const { viewport } = state;
  const wide = viewport.width >= FLOAT_MIN_WIDTH;
  // On a wide desk a window narrows, if it must, so it fits right of the icons.
  const room = wide ? viewport.width - ICONS_CLEAR - MARGIN : viewport.width;
  const size = clampRect(
    { x: 0, y: 0, ...app.defaultSize, width: Math.min(app.defaultSize.width, room) },
    app.minSize,
    viewport,
  );
  const step = (state.windows.length % CASCADE_STEPS) * CASCADE;
  const centred = Math.round((viewport.width - size.width) / 2) + step;
  const x = wide ? Math.max(ICONS_CLEAR, centred) : centred;
  const below = Math.max(app.minSize.height, viewport.height - 2 * TOP - step);
  return { x, y: TOP + step, width: size.width, height: Math.min(size.height, below) };
}

function update(state: WmState, id: string, change: (win: Win) => Win): WmState {
  let changed = false;
  const windows = state.windows.map((win) => {
    if (win.id !== id) {
      return win;
    }
    const next = change(win);
    changed = changed || next !== win;
    return next;
  });
  return changed ? { ...state, windows } : state;
}

function raise(state: WmState, id: string): WmState {
  if (!findWindow(state, id) || topWindow(state)?.id === id) {
    return state;
  }
  const raised = update(state, id, (win) => ({ ...win, z: state.nextZ }));
  return { ...raised, nextZ: state.nextZ + 1 };
}

/** Turn a snapped window into a free one of its remembered size, at the place it is drawn. */
function freed(win: Win, viewport: Size): Rect {
  const shown = displayRect(win, viewport);
  return win.snap === 'none'
    ? shown
    : { x: shown.x, y: shown.y, width: win.rect.width, height: win.rect.height };
}

function place(state: WmState, id: string, next: (win: Win) => Rect): WmState {
  return update(state, id, (win) => ({
    ...win,
    snap: 'none',
    rect: clampRect(next(win), getApp(win.appId).minSize, state.viewport),
  }));
}

export function wmReducer(state: WmState, action: WmAction): WmState {
  switch (action.type) {
    case 'open': {
      const existing = findWindow(state, action.appId);
      if (existing) {
        const args = action.args;
        const withArgs = args ? update(state, existing.id, (win) => ({ ...win, args })) : state;
        return raise(withArgs, existing.id);
      }
      const app = getApp(action.appId);
      const remembered = state.remembered?.[app.id];
      const created: Win = {
        id: app.id,
        appId: app.id,
        title: app.title,
        rect: clampRect(remembered?.rect ?? newRect(state, app.id), app.minSize, state.viewport),
        snap: remembered?.snap ?? 'none',
        z: state.nextZ,
        ...(action.args ? { args: action.args } : {}),
      };
      return { ...state, windows: [...state.windows, created], nextZ: state.nextZ + 1 };
    }

    case 'close': {
      const closing = findWindow(state, action.id);
      if (!closing) {
        return state;
      }
      return {
        ...state,
        windows: state.windows.filter((win) => win.id !== action.id),
        remembered: { ...state.remembered, [closing.id]: { rect: closing.rect, snap: closing.snap } },
      };
    }

    case 'reset':
      return startState(state.viewport);

    case 'focus':
      return raise(state, action.id);

    case 'cycle': {
      const count = state.windows.length;
      const top = topWindow(state);
      if (!top || count < 2) {
        return state;
      }
      const index = state.windows.indexOf(top);
      const next = state.windows[(index + action.dir + count) % count];
      return next ? raise(state, next.id) : state;
    }

    case 'move':
      return place(state, action.id, (win) => ({
        ...freed(win, state.viewport),
        x: action.x,
        y: action.y,
      }));

    case 'moveBy':
      return place(state, action.id, (win) => {
        const rect = freed(win, state.viewport);
        return { ...rect, x: rect.x + action.dx, y: rect.y + action.dy };
      });

    case 'resize':
    case 'resizeBy':
      return place(state, action.id, (win) => {
        // Resizing starts from the size on screen, so a snapped window does not jump.
        const rect = displayRect(win, state.viewport);
        const width = action.type === 'resize' ? action.width : rect.width + action.dw;
        const height = action.type === 'resize' ? action.height : rect.height + action.dh;
        // The top left corner stays put. Only the far edges move.
        return {
          ...rect,
          width: Math.min(width, state.viewport.width - MARGIN - rect.x),
          height: Math.min(height, state.viewport.height - MARGIN - rect.y),
        };
      });

    case 'snap':
      return update(state, action.id, (win) =>
        win.snap === action.snap ? win : { ...win, snap: action.snap },
      );

    case 'toggleMax':
      return update(state, action.id, (win) => ({
        ...win,
        snap: win.snap === 'max' ? 'none' : 'max',
      }));

    case 'setTitle':
      return update(state, action.id, (win) =>
        win.title === action.title ? win : { ...win, title: action.title },
      );

    case 'setGeometry':
      // Place and snap only. The title, the arguments and the stacking order stay as they are.
      return update(state, action.id, (win) =>
        win.snap === action.snap && sameRect(win.rect, action.rect)
          ? win
          : { ...win, rect: action.rect, snap: action.snap },
      );

    case 'tile': {
      // Equal columns in the order the windows were opened. Each keeps its smallest size.
      const count = state.windows.length;
      if (count === 0) {
        return state;
      }
      const { width, height } = state.viewport;
      const column = Math.floor((width - (count + 1) * MARGIN) / count);
      const windows = state.windows.map((win, index): Win => ({
        ...win,
        snap: 'none',
        rect: clampRect(
          {
            x: MARGIN + index * (column + MARGIN),
            y: MARGIN,
            width: column,
            height: height - 2 * MARGIN,
          },
          getApp(win.appId).minSize,
          state.viewport,
        ),
      }));
      return { ...state, windows };
    }

    case 'viewport': {
      const { width, height } = action.size;
      if (!(width > 0 && height > 0)) {
        return state;
      }
      if (width === state.viewport.width && height === state.viewport.height) {
        return state;
      }
      let moved = false;
      const windows = state.windows.map((win) => {
        const rect = clampRect(win.rect, getApp(win.appId).minSize, { width, height });
        if (sameRect(rect, win.rect)) {
          return win;
        }
        moved = true;
        return { ...win, rect };
      });
      // Keep the same list when no window had to move, so nothing is saved for a plain resize.
      return { ...state, viewport: { width, height }, windows: moved ? windows : state.windows };
    }

    default:
      return state;
  }
}
