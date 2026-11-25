/*
 * The desk: wallpaper, status bar, workspace with desktop icons and windows, dock and launcher.
 *
 * State lives in the window manager reducer (wm.ts). This file wires it to the DOM:
 * focus, keys, deep links, saved layout, the live region and the OsApi given to apps.
 * Other code relies only on the Shell export and its props.
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { DeskNode } from '../shared/deskTree';
import type { AppArgs, AppId, OsApi, ViewMode } from '../types';
import {
  COMMAND_EVENT,
  LISTING_APP,
  runCommand,
  type CommandEventDetail,
  type Effect,
  type Theme,
} from './commands';
import { formatDeepLink, parseDeepLink } from './deeplink';
import { DesktopIcons, appForNode } from './DesktopIcons';
import { Dock } from './Dock';
import { Launcher } from './Launcher';
import { MOVE_HINT, RESIZE_HINT, keyAction, type Mode } from './keymap';
import {
  LAYOUT_KEY,
  defaultLayout,
  estimateWorkspace,
  restoreLayout,
  serialiseLayout,
} from './layout';
import { ShortcutsDialog } from './ShortcutsDialog';
import { StatusBar } from './StatusBar';
import { Wallpaper } from './Wallpaper';
import { Window, windowDomId } from './Window';
import {
  displayRect,
  findWindow,
  topWindow,
  wmReducer,
  type Rect,
  type Snap,
  type WmState,
} from './wm';
import './shell.css';

export interface ShellProps {
  setView: (view: ViewMode) => void;
  /**
   * True when the visitor asked for the desk from the plain view. Focus then starts on
   * the top window. At page load it is false, so the desk never takes focus by itself.
   */
  takeFocus?: boolean;
}

/** localStorage key for the desk theme. */
export const THEME_KEY = 'os-theme';

/** A focus request for "whichever window is on top after the next render". */
const TOP = '\u0000top';

/** The file the Listing shows when it is opened from the dock with nothing to show. */
const LISTING_START = 'tearsheet.txt';

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    // Storage can be blocked. Carry on without it.
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Nothing to do. The value lasts for this page load only.
  }
}

/** The saved layout or the default one, then the app named in the address on top. */
function initialState(): WmState {
  const viewport = estimateWorkspace({ width: window.innerWidth, height: window.innerHeight });
  const base = restoreLayout(readStorage(LAYOUT_KEY), viewport) ?? defaultLayout(viewport);
  const link = parseDeepLink(window.location.hash);
  return link ? wmReducer(base, { type: 'open', appId: link.appId, args: link.args }) : base;
}

const MOTION_QUERY = '(prefers-reduced-motion: no-preference)';

/** True unless the browser says motion is fine. No answer counts as "reduce". */
function useReducedMotion(): boolean {
  const [allowed, setAllowed] = useState(
    () => typeof window.matchMedia === 'function' && window.matchMedia(MOTION_QUERY).matches,
  );
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') {
      return;
    }
    const media = window.matchMedia(MOTION_QUERY);
    const onChange = () => setAllowed(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  return !allowed;
}

interface ModeState {
  mode: Mode;
  id: string;
  /** Place and snap of the window when the mode began. Esc puts them back, and nothing else. */
  origin: { rect: Rect; snap: Snap };
}

export function Shell({ setView, takeFocus = false }: ShellProps) {
  const [state, dispatch] = useReducer(wmReducer, undefined, initialState);
  const [modeState, setModeState] = useState<ModeState | null>(null);
  const [theme, setTheme] = useState<Theme>(() =>
    readStorage(THEME_KEY) === 'paper' ? 'paper' : 'desk',
  );
  const [helpOpen, setHelpOpen] = useState(false);
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [live, setLive] = useState({ text: '', count: 0 });
  const reducedMotion = useReducedMotion();

  const desk = useRef<HTMLElement>(null);
  const launcherButton = useRef<HTMLButtonElement>(null);
  /** Where keyboard focus was when the launcher opened. Esc puts it back. */
  const launcherReturn = useRef<Element | null>(null);
  const helpButton = useRef<HTMLButtonElement>(null);
  const focusRequest = useRef<string | null>(takeFocus ? TOP : null);
  const [, render] = useReducer((count: number) => count + 1, 0);
  const booted = useRef(false);
  // The layout is saved only after the visitor changes it.
  const loadedWindows = useRef(state.windows);

  // Event handlers read the newest state through these refs.
  const stateRef = useRef(state);
  stateRef.current = state;
  const mode = modeState && findWindow(state, modeState.id) ? modeState : null;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const launcherOpenRef = useRef(launcherOpen);
  launcherOpenRef.current = launcherOpen;

  const announce = useCallback((message: string) => {
    setLive((current) => ({ text: message, count: current.count + 1 }));
  }, []);

  /** Ask for keyboard focus on a window (or TOP) once the next render is done. */
  const requestFocus = useCallback((target: string) => {
    focusRequest.current = target;
    // The action beside this call may change nothing, so make sure a render follows.
    render();
  }, []);

  const openApp = useCallback(
    (appId: AppId, args?: AppArgs) => {
      dispatch({ type: 'open', appId, args });
      requestFocus(appId);
    },
    [requestFocus],
  );

  const focusWindow = useCallback(
    (windowId: string) => {
      dispatch({ type: 'focus', id: windowId });
      requestFocus(windowId);
    },
    [requestFocus],
  );

  const closeWindow = useCallback(
    (windowId: string) => {
      const frame = document.getElementById(windowDomId(windowId));
      const active = document.activeElement;
      dispatch({ type: 'close', id: windowId });
      setModeState((current) => (current?.id === windowId ? null : current));
      // Keep keyboard users on the desk when their window goes away.
      if (!active || active === document.body || frame?.contains(active)) {
        requestFocus(TOP);
      }
    },
    [requestFocus],
  );

  const setTitle = useCallback((windowId: string, title: string) => {
    dispatch({ type: 'setTitle', id: windowId, title });
  }, []);

  const os = useMemo<OsApi>(
    () => ({ openApp, closeWindow, focusWindow, setTitle, announce, setView, reducedMotion }),
    [openApp, closeWindow, focusWindow, setTitle, announce, setView, reducedMotion],
  );

  const changeTheme = useCallback((next: Theme) => {
    setTheme(next);
    writeStorage(THEME_KEY, next);
  }, []);

  /** Start a keyboard mode on a window, or end it when it is already on. */
  const toggleMode = useCallback(
    (wanted: Mode, windowId: string) => {
      const current = modeRef.current;
      if (current && current.mode === wanted && current.id === windowId) {
        setModeState(null);
        return;
      }
      const target = findWindow(stateRef.current, windowId);
      if (!target) {
        return;
      }
      // Focus first: leaving the old mode button ends the old mode, then the new one starts.
      document
        .getElementById(windowDomId(windowId))
        ?.querySelector<HTMLElement>(`[data-mode="${wanted}"]`)
        ?.focus();
      setModeState({
        mode: wanted,
        id: windowId,
        origin: { rect: target.rect, snap: target.snap },
      });
      announce(wanted === 'move' ? MOVE_HINT : RESIZE_HINT);
    },
    [announce],
  );

  /** Run a line from the launcher or an app. Gives the reply and the kind of effect it had. */
  const execute = useCallback(
    (input: string, from?: string): { message: string; effect: Effect['type'] | undefined } => {
      const { message, effect } = runCommand(input, stateRef.current, from);
      switch (effect?.type) {
        case 'open':
          openApp(effect.appId, effect.args);
          break;
        case 'focus':
          focusWindow(effect.id);
          break;
        case 'close':
          closeWindow(effect.id);
          break;
        case 'snap':
          dispatch({ type: 'snap', id: effect.id, snap: effect.snap });
          break;
        case 'tile':
          dispatch({ type: 'tile' });
          break;
        case 'theme':
          changeTheme(effect.theme);
          break;
        case 'plain':
          setView('plain');
          break;
        case 'help':
          setHelpOpen(true);
          break;
        default:
          break;
      }
      return { message, effect: effect?.type };
    },
    [openApp, focusWindow, closeWindow, changeTheme, setView],
  );

  const openLauncher = useCallback(() => {
    launcherReturn.current = document.activeElement;
    setLauncherOpen(true);
  }, []);

  /** Close the launcher and put keyboard focus back where it was. */
  const closeLauncher = useCallback(() => {
    setLauncherOpen(false);
    const back = launcherReturn.current;
    launcherReturn.current = null;
    if (back instanceof HTMLElement && back.isConnected && back !== document.body) {
      back.focus();
    } else {
      requestFocus(TOP);
    }
  }, [requestFocus]);

  /** Run a line typed or pressed in the launcher. It closes once the line has done something. */
  const runFromLauncher = useCallback(
    (text: string): string => {
      const { message, effect } = execute(text);
      announce(message);
      if (effect) {
        setLauncherOpen(false);
        launcherReturn.current = null;
        // Opening and focusing ask for focus themselves. The shortcut list takes its own.
        if (effect !== 'open' && effect !== 'focus' && effect !== 'help' && effect !== 'plain') {
          requestFocus(TOP);
        }
      }
      return message;
    },
    [execute, announce, requestFocus],
  );

  /** A dock tile. The Listing needs something to show, so it starts on the tear sheet file. */
  const openFromDock = useCallback(
    (appId: AppId) => {
      const isOpen = findWindow(stateRef.current, appId) !== undefined;
      if (appId === LISTING_APP && !isOpen) {
        openApp(appId, { path: LISTING_START });
      } else {
        openApp(appId);
      }
    },
    [openApp],
  );

  const openNode = useCallback(
    (node: DeskNode) => openApp(appForNode(node), { path: node.path }),
    [openApp],
  );

  // Windows that are on screen at load do not fade in. Later ones may.
  useEffect(() => {
    booted.current = true;
  }, []);

  // Move keyboard focus after a render, when an action asked for it.
  useEffect(() => {
    const request = focusRequest.current;
    if (request === null) {
      return;
    }
    focusRequest.current = null;
    const id = request === TOP ? topWindow(state)?.id : request;
    const frame = id ? document.getElementById(windowDomId(id)) : null;
    // With no window left, focus lands on the dock.
    (frame ?? launcherButton.current)?.focus();
  });

  // Keep the workspace size in step with the element.
  useEffect(() => {
    const element = desk.current;
    if (!element) {
      return;
    }
    const measure = () => {
      dispatch({
        type: 'viewport',
        size: { width: element.clientWidth, height: element.clientHeight },
      });
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Save the layout whenever a window changes.
  useEffect(() => {
    if (state.windows !== loadedWindows.current) {
      writeStorage(LAYOUT_KEY, serialiseLayout(stateRef.current));
    }
  }, [state.windows]);

  // The address names the focused app, so a copied link opens the same window.
  const top = topWindow(state);
  const hash = top ? formatDeepLink(top.appId, top.args) : '';
  useEffect(() => {
    if (window.location.hash === hash) {
      return;
    }
    const url = hash || window.location.pathname + window.location.search;
    window.history.replaceState(window.history.state, '', url);
  }, [hash]);

  // Follow links to "#/app/<id>" and commands sent by apps.
  useEffect(() => {
    const onHashChange = () => {
      const link = parseDeepLink(window.location.hash);
      if (link) {
        openApp(link.appId, link.args);
      }
    };
    const onCommand = (event: Event) => {
      const detail = (event as CustomEvent<CommandEventDetail | undefined>).detail;
      if (detail && typeof detail.input === 'string') {
        detail.reply = execute(detail.input, detail.from).message;
      }
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener(COMMAND_EVENT, onCommand);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener(COMMAND_EVENT, onCommand);
    };
  }, [openApp, execute]);

  // A keyboard mode ends when focus leaves its button. Tab is never held back.
  useEffect(() => {
    if (!modeState) {
      return;
    }
    const onFocusOut = (event: FocusEvent) => {
      const target = event.target;
      if (target instanceof Element && target.matches(`[data-mode="${modeState.mode}"]`)) {
        setModeState(null);
      }
    };
    document.addEventListener('focusout', onFocusOut);
    return () => document.removeEventListener('focusout', onFocusOut);
  }, [modeState]);

  // The keyboard map. See keymap.ts for the chords.
  // The chords are caught before the page sees them, text fields included: the Console
  // input is where focus mostly is, and the keys must work from there. Plain typing and
  // AltGr never match a chord, so they pass through.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const current = modeRef.current;
      const action = event.defaultPrevented ? null : keyAction(event, current?.mode ?? null);
      if (!action) {
        return;
      }
      if (action.type === 'leave') {
        setModeState(null);
        return;
      }
      const focused = topWindow(stateRef.current);
      switch (action.type) {
        case 'launcher':
          if (launcherOpenRef.current) {
            document.getElementById('os-command')?.focus();
          } else {
            openLauncher();
          }
          break;
        case 'cycle':
          dispatch({ type: 'cycle', dir: action.dir });
          requestFocus(TOP);
          break;
        case 'close':
          if (focused) {
            closeWindow(focused.id);
          }
          break;
        case 'mode':
          if (focused) {
            toggleMode(action.mode, focused.id);
          }
          break;
        case 'nudge':
          if (current?.mode === 'move') {
            dispatch({ type: 'moveBy', id: current.id, dx: action.dx, dy: action.dy });
          } else if (current) {
            dispatch({ type: 'resizeBy', id: current.id, dw: action.dx, dh: action.dy });
          }
          break;
        case 'snap':
          if (current) {
            dispatch({ type: 'snap', id: current.id, snap: action.snap });
          }
          break;
        case 'cancel':
          if (current) {
            dispatch({ type: 'setGeometry', id: current.id, ...current.origin });
          }
          setModeState(null);
          break;
        case 'drop':
          setModeState(null);
          break;
        default:
          break;
      }
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [closeWindow, toggleMode, requestFocus, openLauncher]);

  const closeHelp = useCallback(() => {
    setHelpOpen(false);
    helpButton.current?.focus();
  }, []);

  return (
    <div className="os-shell" data-theme={theme}>
      <Wallpaper />

      <StatusBar
        reducedMotion={reducedMotion}
        theme={theme}
        activeTitle={top?.title ?? ''}
        onTheme={changeTheme}
        onPlain={() => setView('plain')}
        onHelp={() => setHelpOpen((open) => !open)}
        helpOpen={helpOpen}
        helpButton={helpButton}
      />

      <main className="os-desk" ref={desk} aria-label="Desk">
        <DesktopIcons onOpen={openNode} />
        {state.windows.map((win) => (
          <Window
            key={win.id}
            win={win}
            rect={displayRect(win, state.viewport)}
            focused={win.id === top?.id}
            mode={mode?.id === win.id ? mode.mode : null}
            animate={booted.current}
            os={os}
            dispatch={dispatch}
            onClose={closeWindow}
            onMode={toggleMode}
          />
        ))}
        {state.windows.length === 0 ? (
          <p className="os-desk__empty">No open windows. Pick an app from the dock below.</p>
        ) : null}
      </main>

      <Dock
        windows={state.windows}
        focusedId={top?.id}
        launcherOpen={launcherOpen}
        launcherButton={launcherButton}
        onLauncher={() => (launcherOpen ? closeLauncher() : openLauncher())}
        onOpen={openFromDock}
      />

      {launcherOpen ? <Launcher onRun={runFromLauncher} onClose={closeLauncher} /> : null}

      {helpOpen ? <ShortcutsDialog onClose={closeHelp} /> : null}

      <div className="os-live visually-hidden" role="status" aria-live="polite">
        {/* A new element each time, so a repeated message is read again. */}
        <span key={live.count}>{live.text}</span>
      </div>
    </div>
  );
}
