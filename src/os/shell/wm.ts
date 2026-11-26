/*
 * The window manager: plain data and one reducer. No DOM access here.
 *
 * One window per app, so the window id is the app id.
 * Positions are in CSS pixels inside the workspace (the area between the bars).
 *
 * Windows tile. The list of windows is in open order, and that is also the tile order.
 *   One tiled window is not tiled: it takes its start rectangle (see aloneRect).
 *   Two make two equal columns. Three: a full-height column on the left, two on the right.
 *   Four or more make a 2 by 2 grid, and windows four onwards share the last tile as tabs.
 * A floating window sits where the visitor put it. Maximise covers the workspace.
 * Under 960 pixels wide nothing tiles: every window fills the workspace.
 * A closed window remembers its place in the order, its mode and its rectangle, so it
 * comes back where it was.
 */
import { getApp } from '../registry';
import type { AppArgs, AppId, Size } from '../types';

/** Gap between a window and the edge of the workspace. */
export const MARGIN = 10;
/** Gap between two tiles. */
export const GAP = 10;
/** Tiles start here: 10 pixels clear of the desktop icon column. */
export const TILE_LEFT = 118;
/** Height of the strip of tabs on the last tile. */
export const TAB_H = 28;
/** Distance of one arrow key press in move mode or resize mode. */
export const STEP = 16;
/** Gap above a window that is not tiled, and above the Summary at the start. */
const TOP = 16;
/** A workspace at least this wide tiles its windows beside the desktop icons. */
export const FLOAT_MIN_WIDTH = 960;
/** On such a workspace no window starts left of this, so the desktop icons stay clear. */
export const ICONS_CLEAR = 124;
/** The app on the first screen. Reset desk brings it back. */
export const START_APP = 'home';
/** Tiles on screen at most. Later windows share the last one as tabs. */
export const MAX_TILES = 4;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A tiled window takes a tile. A floating one sits where the visitor put it. */
export type WinMode = 'tiled' | 'floating';

/** Where Shift and an arrow, or the snap words, put a window. */
export type Place = 'first' | 'last' | 'max' | 'restore';

export interface Win {
  id: string;
  appId: AppId;
  title: string;
  args?: AppArgs;
  mode: WinMode;
  /** True while the window covers the workspace. */
  max: boolean;
  /** The floating rectangle. Set once the window has floated, and kept while it is tiled. */
  float?: Rect;
  /** Stacking order. The highest number is on top and has the focus. */
  z: number;
  /** Height the content asked for when it ran on past the bottom edge. */
  need?: number;
  /** True once the visitor resized the window: its content no longer makes it taller. */
  sized?: boolean;
}

/** Where a closed window was, so it opens there again. */
export interface Remembered {
  mode: WinMode;
  max: boolean;
  /** Its place in the open order. */
  index: number;
  float?: Rect;
  need?: number;
  sized?: boolean;
}

export interface WmState {
  /** In open order. This is the tile order and the Tab order. */
  windows: Win[];
  /** Size of the workspace. */
  viewport: Size;
  nextZ: number;
  /** Place and mode of closed windows, by app id. */
  remembered?: Readonly<Record<string, Remembered>>;
}

/** Place, mode and size of a window, as Esc in move mode puts them back. */
export interface Geometry {
  mode: WinMode;
  max: boolean;
  index: number;
  float?: Rect | undefined;
}

export type WmAction =
  | { type: 'open'; appId: AppId; args?: AppArgs | undefined }
  | { type: 'close'; id: string }
  | { type: 'focus'; id: string }
  | { type: 'cycle'; dir: 1 | -1 }
  /** Put a floating window at a point. A tiled one floats there at the size it has on screen. */
  | { type: 'move'; id: string; x: number; y: number }
  /** Move mode: nudge a floating window, or swap a tile with its neighbour. */
  | { type: 'moveBy'; id: string; dx: number; dy: number }
  | { type: 'resize'; id: string; width: number; height: number }
  | { type: 'resizeBy'; id: string; dw: number; dh: number }
  /** Float a window: at the given rectangle (a drag), or where it last floated. */
  | { type: 'float'; id: string; rect?: Rect }
  /** Put a floating window back in the tiles, at its old place in the order. */
  | { type: 'tileOne'; id: string }
  /** Alt+T: float a tile, or tile a floating window. */
  | { type: 'toggleFloat'; id: string }
  | { type: 'place'; id: string; place: Place }
  | { type: 'toggleMax'; id: string }
  | { type: 'setTitle'; id: string; title: string }
  | { type: 'setGeometry'; id: string; geometry: Geometry }
  /** The content runs on past the bottom edge and needs this much height in all. */
  | { type: 'fit'; id: string; height: number }
  /** Tile every window. */
  | { type: 'tile' }
  /** Close every window, forget their places and open the Summary at its start. */
  | { type: 'reset' }
  | { type: 'viewport'; size: Size };

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), Math.max(low, high));
}

/** Keep a floating rectangle inside the workspace and no smaller than the app allows. */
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

function sameRect(a: Rect | undefined, b: Rect | undefined): boolean {
  if (!a || !b) {
    return a === b;
  }
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

/** True when the workspace is too narrow to tile: every window then fills it. */
export function isNarrow(viewport: Size): boolean {
  return viewport.width < FLOAT_MIN_WIDTH;
}

/** The whole workspace less the margin. Maximised windows take it. */
export function fullRect(viewport: Size): Rect {
  return {
    x: MARGIN,
    y: MARGIN,
    width: Math.max(0, viewport.width - 2 * MARGIN),
    height: Math.max(0, viewport.height - 2 * MARGIN),
  };
}

/**
 * The Summary's place on the first screen, for a workspace W wide and H high (W 960 or more):
 * x = max(124, round(W / 2 - 500)), y = 16, width = min(1000, W - 140), height = H - 32.
 *   1440 by 788 (a 1440x900 page): 220, 16, 1000 by 756.
 *   1024 by 656 (a 1024x768 page): 124, 16, 884 by 624.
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

/**
 * A window's own rectangle: the default size of its app, centred, 16 pixels down, never
 * left of 124 on a wide desk. It is never shorter than its content asked for, while there
 * is room. The Summary takes its start rectangle.
 */
export function ownRect(win: Pick<Win, 'appId' | 'need'>, viewport: Size): Rect {
  if (win.appId === START_APP) {
    return startRect(viewport);
  }
  const app = getApp(win.appId);
  const wide = !isNarrow(viewport);
  const room = wide ? viewport.width - ICONS_CLEAR - MARGIN : viewport.width - 2 * MARGIN;
  const width = Math.max(0, Math.min(app.defaultSize.width, room));
  const height = Math.max(
    0,
    Math.min(Math.max(app.defaultSize.height, win.need ?? 0), viewport.height - 2 * TOP),
  );
  const centred = Math.round((viewport.width - width) / 2);
  return { x: wide ? Math.max(ICONS_CLEAR, centred) : centred, y: TOP, width, height };
}

/**
 * The tiles for a number of windows, in tile order. Tiles fill x 118 to W minus 10 and
 * y 10 to H minus 10, with 10 pixel gaps. A spare pixel goes to the right or lower tile.
 * At 1440 by 788 four windows give 651 by 379 tiles at (118, 10), (779, 10), (118, 399)
 * and (779, 399). One window gets one tile with the whole area: aloneRect is used instead.
 */
export function tileRects(count: number, viewport: Size): Rect[] {
  const tiles = Math.min(count, MAX_TILES);
  if (tiles <= 0) {
    return [];
  }
  const left = TILE_LEFT;
  const top = MARGIN;
  const width = Math.max(0, viewport.width - MARGIN - left);
  const height = Math.max(0, viewport.height - 2 * MARGIN);
  if (tiles === 1) {
    return [{ x: left, y: top, width, height }];
  }
  const leftWidth = Math.floor((width - GAP) / 2);
  const rightWidth = width - GAP - leftWidth;
  const rightX = left + leftWidth + GAP;
  const upper = Math.floor((height - GAP) / 2);
  const lower = height - GAP - upper;
  const lowerY = top + upper + GAP;
  const column = (x: number, w: number): Rect => ({ x, y: top, width: w, height });
  if (tiles === 2) {
    return [column(left, leftWidth), column(rightX, rightWidth)];
  }
  if (tiles === 3) {
    return [
      column(left, leftWidth),
      { x: rightX, y: top, width: rightWidth, height: upper },
      { x: rightX, y: lowerY, width: rightWidth, height: lower },
    ];
  }
  return [
    { x: left, y: top, width: leftWidth, height: upper },
    { x: rightX, y: top, width: rightWidth, height: upper },
    { x: left, y: lowerY, width: leftWidth, height: lower },
    { x: rightX, y: lowerY, width: rightWidth, height: lower },
  ];
}

/**
 * How a window is placed:
 *   alone     the only tiled window, at its own rectangle
 *   tile      one of two to four tiles
 *   tab       one of the windows that share the last tile
 *   floating  where the visitor put it
 *   full      the workspace is too narrow to tile
 */
export type Role = 'alone' | 'tile' | 'tab' | 'floating' | 'full';

export interface Placed {
  /** Where to draw the window. */
  rect: Rect;
  /** Where it would be without Maximise. A drag from a maximised window starts here. */
  base: Rect;
  role: Role;
  /** A tab that is not the one on show. It stays mounted, hidden and inert. */
  hidden: boolean;
  /** True for the first tile. "Move to first place" is not offered there. */
  first: boolean;
}

export interface TabStrip {
  /** The strip, on top of the last tile. */
  rect: Rect;
  /** The windows that share the tile, in tile order. */
  ids: string[];
  /** The one on show: the one highest in the stacking order. */
  shown: string;
}

export interface Layout {
  placed: Map<string, Placed>;
  tabs: TabStrip | null;
}

/** Where every window goes. */
export function layout(state: WmState): Layout {
  const { viewport } = state;
  const placed = new Map<string, Placed>();
  const full = fullRect(viewport);
  const put = (win: Win, base: Rect, role: Role, hidden = false, first = false) => {
    placed.set(win.id, { rect: win.max ? full : base, base, role, hidden: hidden && !win.max, first });
  };

  if (isNarrow(viewport)) {
    for (const win of state.windows) {
      placed.set(win.id, { rect: full, base: full, role: 'full', hidden: false, first: false });
    }
    return { placed, tabs: null };
  }

  const tiled = state.windows.filter((win) => win.mode === 'tiled');
  let tabs: TabStrip | null = null;
  if (tiled.length === 1) {
    const only = tiled[0] as Win;
    put(only, ownRect(only, viewport), 'alone', false, true);
  } else if (tiled.length > 1) {
    const rects = tileRects(tiled.length, viewport);
    const group = tiled.slice(MAX_TILES - 1);
    tiled.slice(0, Math.min(tiled.length, MAX_TILES - 1)).forEach((win, index) => {
      put(win, rects[index] as Rect, 'tile', false, index === 0);
    });
    if (tiled.length === MAX_TILES) {
      put(tiled[MAX_TILES - 1] as Win, rects[MAX_TILES - 1] as Rect, 'tile');
    } else if (tiled.length > MAX_TILES) {
      const last = rects[MAX_TILES - 1] as Rect;
      const shown = group.reduce((top, win) => (win.z > top.z ? win : top));
      const body: Rect = { ...last, y: last.y + TAB_H, height: Math.max(0, last.height - TAB_H) };
      for (const win of group) {
        put(win, body, 'tab', win.id !== shown.id);
      }
      tabs = {
        rect: { ...last, height: TAB_H },
        ids: group.map((win) => win.id),
        shown: shown.id,
      };
    }
  }
  for (const win of state.windows) {
    if (win.mode === 'floating') {
      const rect = clampRect(win.float ?? ownRect(win, viewport), getApp(win.appId).minSize, viewport);
      put(win, rect, 'floating');
    }
  }
  return { placed, tabs };
}

/** Where one window is drawn. */
export function displayRect(win: Win, state: WmState): Rect {
  return layout(state).placed.get(win.id)?.rect ?? fullRect(state.viewport);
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

/** The first screen: the Summary alone, at its start rectangle. */
function startState(viewport: Size): WmState {
  const app = getApp(START_APP);
  const win: Win = { id: app.id, appId: app.id, title: app.title, mode: 'tiled', max: false, z: 1 };
  return { windows: [win], viewport, nextZ: 2, remembered: {} };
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

/** Move a window to a new index in the open order. */
function reorder(state: WmState, id: string, index: number): WmState {
  const from = state.windows.findIndex((win) => win.id === id);
  if (from < 0) {
    return state;
  }
  const to = clamp(index, 0, state.windows.length - 1);
  if (from === to) {
    return state;
  }
  const windows = [...state.windows];
  const [moving] = windows.splice(from, 1);
  windows.splice(to, 0, moving as Win);
  return { ...state, windows };
}

/** The size a window has on screen, as a floating rectangle of its own. */
function shownRect(state: WmState, win: Win): Rect {
  return displayRect(win, state);
}

/** Float a window at a rectangle, kept inside the workspace. */
function floatAt(state: WmState, id: string, rect: Rect, extra: Partial<Win> = {}): WmState {
  return update(state, id, (win) => ({
    ...win,
    ...extra,
    mode: 'floating',
    max: false,
    float: clampRect(rect, getApp(win.appId).minSize, state.viewport),
  }));
}

/** The tiled neighbour of a tile, one step back or on. */
function swapNeighbour(state: WmState, id: string, dir: 1 | -1): WmState {
  const tiled = state.windows.filter((win) => win.mode === 'tiled');
  const at = tiled.findIndex((win) => win.id === id);
  const other = tiled[at + dir];
  if (at < 0 || !other) {
    return state;
  }
  const a = state.windows.findIndex((win) => win.id === id);
  const b = state.windows.findIndex((win) => win.id === other.id);
  const windows = [...state.windows];
  windows[a] = other;
  windows[b] = state.windows[a] as Win;
  return { ...state, windows };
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
        mode: remembered?.mode ?? 'tiled',
        max: remembered?.max ?? false,
        z: state.nextZ,
        ...(remembered?.float ? { float: remembered.float } : {}),
        ...(remembered?.need ? { need: remembered.need } : {}),
        ...(remembered?.sized ? { sized: true } : {}),
        ...(action.args ? { args: action.args } : {}),
      };
      // A new window goes last. A window that was open before goes back to its place.
      const index = Math.min(remembered?.index ?? state.windows.length, state.windows.length);
      const windows = [...state.windows];
      windows.splice(index, 0, created);
      return { ...state, windows, nextZ: state.nextZ + 1 };
    }

    case 'close': {
      const index = state.windows.findIndex((win) => win.id === action.id);
      const closing = state.windows[index];
      if (!closing) {
        return state;
      }
      const kept: Remembered = {
        mode: closing.mode,
        max: closing.max,
        index,
        ...(closing.float ? { float: closing.float } : {}),
        ...(closing.need ? { need: closing.need } : {}),
        ...(closing.sized ? { sized: true } : {}),
      };
      return {
        ...state,
        windows: state.windows.filter((win) => win.id !== action.id),
        remembered: { ...state.remembered, [closing.id]: kept },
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

    case 'move': {
      const win = findWindow(state, action.id);
      if (!win) {
        return state;
      }
      const shown = shownRect(state, win);
      return floatAt(state, action.id, { ...shown, x: action.x, y: action.y });
    }

    case 'moveBy': {
      const win = findWindow(state, action.id);
      if (!win) {
        return state;
      }
      if (win.mode === 'tiled' && !isNarrow(state.viewport)) {
        return swapNeighbour(state, action.id, action.dx + action.dy < 0 ? -1 : 1);
      }
      const shown = shownRect(state, win);
      return floatAt(state, action.id, { ...shown, x: shown.x + action.dx, y: shown.y + action.dy });
    }

    case 'resize':
    case 'resizeBy': {
      const win = findWindow(state, action.id);
      if (!win) {
        return state;
      }
      // Resizing starts from the size on screen, so a tile does not jump. It then floats.
      const rect = shownRect(state, win);
      const width = action.type === 'resize' ? action.width : rect.width + action.dw;
      const height = action.type === 'resize' ? action.height : rect.height + action.dh;
      // The top left corner stays put. Only the far edges move.
      return floatAt(
        state,
        action.id,
        {
          ...rect,
          width: Math.min(width, state.viewport.width - MARGIN - rect.x),
          height: Math.min(height, state.viewport.height - MARGIN - rect.y),
        },
        { sized: true },
      );
    }

    case 'float': {
      const win = findWindow(state, action.id);
      if (!win || (win.mode === 'floating' && !action.rect && !win.max)) {
        return state;
      }
      const rect = action.rect ?? win.float ?? ownRect(win, state.viewport);
      return floatAt(state, action.id, rect);
    }

    case 'tileOne':
      return update(state, action.id, (win) =>
        win.mode === 'tiled' && !win.max ? win : { ...win, mode: 'tiled', max: false },
      );

    case 'toggleFloat': {
      const win = findWindow(state, action.id);
      if (!win) {
        return state;
      }
      return win.mode === 'floating'
        ? wmReducer(state, { type: 'tileOne', id: win.id })
        : wmReducer(state, { type: 'float', id: win.id });
    }

    case 'place': {
      const win = findWindow(state, action.id);
      if (!win) {
        return state;
      }
      switch (action.place) {
        case 'max':
          return win.max ? state : update(state, win.id, (item) => ({ ...item, max: true }));
        case 'restore':
          return win.max ? update(state, win.id, (item) => ({ ...item, max: false })) : state;
        default: {
          const tiled = update(state, win.id, (item) =>
            item.mode === 'tiled' ? item : { ...item, mode: 'tiled', max: false },
          );
          return reorder(tiled, win.id, action.place === 'first' ? 0 : tiled.windows.length - 1);
        }
      }
    }

    case 'toggleMax':
      return update(state, action.id, (win) => ({ ...win, max: !win.max }));

    case 'setTitle':
      return update(state, action.id, (win) =>
        win.title === action.title ? win : { ...win, title: action.title },
      );

    case 'setGeometry': {
      // Place, mode and size only. The title, the arguments and the stacking order stay.
      const { geometry } = action;
      const changed = update(state, action.id, (win) => {
        if (
          win.mode === geometry.mode &&
          win.max === geometry.max &&
          sameRect(win.float, geometry.float)
        ) {
          return win;
        }
        const next: Win = { ...win, mode: geometry.mode, max: geometry.max };
        if (geometry.float) {
          next.float = geometry.float;
        } else {
          delete next.float;
        }
        return next;
      });
      return reorder(changed, action.id, geometry.index);
    }

    case 'fit': {
      const win = findWindow(state, action.id);
      if (!win || win.sized || win.max || isNarrow(state.viewport)) {
        return state;
      }
      const height = Math.round(action.height);
      if (win.mode === 'tiled') {
        // Only the window alone has room to grow. Tiles keep their share and scroll.
        const alone = state.windows.filter((item) => item.mode === 'tiled').length === 1;
        return alone && height > (win.need ?? 0) ? update(state, win.id, (item) => ({ ...item, need: height })) : state;
      }
      const rect = shownRect(state, win);
      if (height <= rect.height) {
        return state;
      }
      // Grow downwards while there is room, then upwards, never past the workspace.
      const room = state.viewport.height - 2 * MARGIN;
      const grown = Math.min(height, room);
      const y = Math.min(rect.y, state.viewport.height - MARGIN - grown);
      if (grown <= rect.height) {
        return state;
      }
      return update(state, win.id, (item) => ({ ...item, float: { ...rect, y, height: grown } }));
    }

    case 'tile': {
      if (state.windows.every((win) => win.mode === 'tiled' && !win.max)) {
        return state;
      }
      return {
        ...state,
        windows: state.windows.map((win) =>
          win.mode === 'tiled' && !win.max ? win : { ...win, mode: 'tiled', max: false },
        ),
      };
    }

    case 'viewport': {
      const { width, height } = action.size;
      if (!(width > 0 && height > 0)) {
        return state;
      }
      if (width === state.viewport.width && height === state.viewport.height) {
        return state;
      }
      const viewport = { width, height };
      let moved = false;
      const windows = state.windows.map((win) => {
        if (!win.float) {
          return win;
        }
        const rect = clampRect(win.float, getApp(win.appId).minSize, viewport);
        if (sameRect(rect, win.float)) {
          return win;
        }
        moved = true;
        return { ...win, float: rect };
      });
      // Keep the same list when no window had to move, so nothing is saved for a plain resize.
      return { ...state, viewport, windows: moved ? windows : state.windows };
    }

    default:
      return state;
  }
}
