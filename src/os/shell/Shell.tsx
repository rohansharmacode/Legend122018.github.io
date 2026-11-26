/*
 * The desk: wallpaper, status bar, workspace with desktop icons and windows, dock and launcher.
 *
 * State lives in the window manager reducer (wm.ts). This file wires it to the DOM:
 * focus, keys, deep links, saved layout, the live region and the OsApi given to apps.
 * Other code relies only on the Shell export and its props.
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { ShowListener } from '../main';
import { copyAddress } from '../shared/clipboard';
import type { AppArgs, AppId, OsApi, ViewMode } from '../types';
import {
  COMMAND_EVENT,
  RESET_MESSAGE,
  runCommand,
  type CommandEventDetail,
  type Effect,
  type Theme,
} from './commands';
import { formatDeepLink, parseDeepLink } from './deeplink';
import { DesktopIcons } from './DesktopIcons';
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
import { HelpDialog } from './HelpDialog';
import { StatusBar } from './StatusBar';
import { ThemePanel } from './ThemePanel';
import { readTheme, themeMessage } from './themes';
import { addToast, Toasts, type Toast } from './Toasts';
import { Wallpaper } from './Wallpaper';
import { Window, windowDomId } from './Window';
import { findWindow, layout, topWindow, wmReducer, type Geometry, type WmState } from './wm';
import './shell.css';

export interface ShellProps {
  setView: (view: ViewMode) => void;
  /**
   * True when the visitor asked for the desk from the plain view. Focus then starts on
   * the top window. At page load it is false, so the desk never takes focus by itself.
   */
  takeFocus?: boolean;
  /**
   * The desk stays mounted while the plain view shows. main.tsx calls the listener each time
   * the desk is on screen again. Gives a function that stops listening.
   */
  onShow?: (listener: ShowListener) => () => void;
}

/** localStorage key for the desk theme. */
export const THEME_KEY = 'os-theme';

/** A focus request for "whichever window is on top after the next render". */
const TOP = '\u0000top';

/** sessionStorage key: set once the visitor has been told how to put a floating window back. */
export const FLOAT_TIP_KEY = 'os-float-tip';

/** Said once a session, the first time a window floats. */
export function floatTip(title: string): string {
  return `${title} floats. Tile window puts it back.`;
}

/** Said when copying the address fails. */
export const COPY_FAILED = 'Copy failed. Select the address in the Contact window.';

type Store = 'localStorage' | 'sessionStorage';

/** Theme and view live in localStorage. The layout lives in sessionStorage: one tab, one visit. */
function readStorage(key: string, store: Store = 'localStorage'): string | null {
  try {
    return window[store].getItem(key);
  } catch {
    // Storage can be blocked. Carry on without it.
    return null;
  }
}

function writeStorage(key: string, value: string, store: Store = 'localStorage'): void {
  try {
    window[store].setItem(key, value);
  } catch {
    // Nothing to do. The value lasts for this page load only.
  }
}

function removeStorage(key: string, store: Store): void {
  try {
    window[store].removeItem(key);
  } catch {
    // Nothing to do.
  }
}

/** True when keys pressed on the element type text, so "?" must type and not open Help. */
function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

/** True while the desk is the view on screen. The plain view leaves the desk mounted. */
function deskShowing(): boolean {
  return document.documentElement.dataset.view === 'os';
}

/** The saved layout or the default one, then the app named in the address on top. */
function initialState(): WmState {
  const viewport = estimateWorkspace({ width: window.innerWidth, height: window.innerHeight });
  const base =
    restoreLayout(readStorage(LAYOUT_KEY, 'sessionStorage'), viewport) ?? defaultLayout(viewport);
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
  /** Place, mode and size of the window when the mode began. Esc puts them back, and nothing else. */
  origin: Geometry;
}

export function Shell({ setView, takeFocus = false, onShow }: ShellProps) {
  const [state, dispatch] = useReducer(wmReducer, undefined, initialState);
  const [modeState, setModeState] = useState<ModeState | null>(null);
  const [theme, setTheme] = useState<Theme>(() => readTheme(readStorage(THEME_KEY)));
  const [themeOpen, setThemeOpen] = useState(false);
  const themeButton = useRef<HTMLButtonElement>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastCount = useRef(0);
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
  // The layout is saved only after the visitor changes it, and not just after a reset.
  const loadedWindows = useRef(state.windows);
  const skipSave = useRef(false);
  /** A window the visitor opened. When it is on top after the render, history gets an entry. */
  const pushFor = useRef<string | null>(null);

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

  /** Say a desk event aloud and show it as a toast. */
  const notify = useCallback(
    (message: string) => {
      announce(message);
      toastCount.current += 1;
      const toast = { id: toastCount.current, text: message };
      setToasts((current) => addToast(current, toast));
    },
    [announce],
  );

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  /** Ask for keyboard focus on a window (or TOP) once the next render is done. */
  const requestFocus = useCallback((target: string) => {
    focusRequest.current = target;
    // The action beside this call may change nothing, so make sure a render follows.
    render();
  }, []);

  /** Open a window without a history entry: for deep links and Back. */
  const showApp = useCallback(
    (appId: AppId, args?: AppArgs) => {
      dispatch({ type: 'open', appId, args });
      requestFocus(appId);
    },
    [requestFocus],
  );

  /** Open a window the visitor asked for. Back then returns to the window before it. */
  const openApp = useCallback(
    (appId: AppId, args?: AppArgs) => {
      pushFor.current = appId;
      showApp(appId, args);
    },
    [showApp],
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

  const changeTheme = useCallback(
    (next: Theme) => {
      setTheme(next);
      writeStorage(THEME_KEY, next);
      notify(themeMessage(next));
    },
    [notify],
  );

  /** Close the Theme panel. Esc and its Close button put focus back on the Theme button. */
  const closeThemes = useCallback((refocus: boolean) => {
    setThemeOpen(false);
    if (refocus) {
      themeButton.current?.focus();
    }
  }, []);

  /** Close every window and show the Summary at its start. */
  const resetDesk = useCallback(() => {
    dispatch({ type: 'reset' });
    setModeState(null);
    removeStorage(LAYOUT_KEY, 'sessionStorage');
    skipSave.current = true;
    notify(RESET_MESSAGE);
    requestFocus(TOP);
  }, [notify, requestFocus]);

  const copy = useCallback(() => {
    void copyAddress().then((ok) => announce(ok ? 'Address copied.' : COPY_FAILED));
  }, [announce]);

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
        origin: {
          mode: target.mode,
          max: target.max,
          index: stateRef.current.windows.indexOf(target),
          float: target.float,
        },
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
        case 'place':
          dispatch({ type: 'place', id: effect.id, place: effect.place });
          break;
        case 'float':
          dispatch({ type: 'float', id: effect.id });
          break;
        case 'tile':
          dispatch({ type: 'tile' });
          break;
        case 'theme':
          changeTheme(effect.theme);
          break;
        case 'themes':
          setThemeOpen(true);
          break;
        case 'plain':
          setView('plain');
          break;
        case 'help':
          setHelpOpen(true);
          break;
        case 'reset':
          resetDesk();
          break;
        case 'copy':
          copy();
          break;
        default:
          break;
      }
      return { message, effect: effect?.type };
    },
    [openApp, focusWindow, closeWindow, changeTheme, setView, resetDesk, copy],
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
      // Reset, copy and a theme announce their own outcome.
      if (effect !== 'reset' && effect !== 'copy' && effect !== 'theme') {
        announce(message);
      }
      if (effect) {
        setLauncherOpen(false);
        launcherReturn.current = null;
        // Opening and focusing ask for focus themselves. Help and the Theme panel take their own.
        if (!['open', 'focus', 'help', 'plain', 'reset', 'themes'].includes(effect)) {
          requestFocus(TOP);
        }
      }
      return message;
    },
    [execute, announce, requestFocus],
  );

  const openFromDock = useCallback((appId: AppId) => openApp(appId), [openApp]);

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

  // The first time a window floats in a session, say how to put it back.
  const modes = useRef(new Map(state.windows.map((win) => [win.id, win.mode])));
  useEffect(() => {
    const before = modes.current;
    modes.current = new Map(state.windows.map((win) => [win.id, win.mode]));
    const lifted = state.windows.find(
      (win) => win.mode === 'floating' && before.has(win.id) && before.get(win.id) !== 'floating',
    );
    if (lifted && readStorage(FLOAT_TIP_KEY, 'sessionStorage') === null) {
      writeStorage(FLOAT_TIP_KEY, '1', 'sessionStorage');
      notify(floatTip(lifted.title));
    }
  }, [state.windows, notify]);

  // Save the layout for this tab whenever a window changes. A reset saves nothing.
  useEffect(() => {
    if (skipSave.current) {
      skipSave.current = false;
      loadedWindows.current = state.windows;
      return;
    }
    if (state.windows !== loadedWindows.current) {
      writeStorage(LAYOUT_KEY, serialiseLayout(stateRef.current), 'sessionStorage');
    }
  }, [state.windows]);

  // The address names the focused app, so a copied link opens the same window.
  // A window the visitor opened adds a history entry. Focus changes and closes replace it.
  // It runs after every render, so it also runs when the desk is shown again.
  const top = topWindow(state);
  const hash = top ? formatDeepLink(top.appId, top.args) : '';
  useEffect(() => {
    const wanted = pushFor.current;
    pushFor.current = null;
    // While the plain view shows, the address belongs to it.
    if (!deskShowing() || window.location.hash === hash) {
      return;
    }
    const url = hash || window.location.pathname + window.location.search;
    if (wanted !== null && wanted === top?.id) {
      window.history.pushState(window.history.state, '', url);
    } else {
      window.history.replaceState(window.history.state, '', url);
    }
  });

  // The desk is on screen again after the plain view. A render writes its address.
  useEffect(() => {
    if (!onShow) {
      return;
    }
    return onShow((focus) => {
      if (focus) {
        requestFocus(TOP);
      } else {
        render();
      }
    });
  }, [onShow, requestFocus]);

  // Follow links to "#/app/<id>" and commands sent by apps.
  useEffect(() => {
    const onHashChange = () => {
      const link = parseDeepLink(window.location.hash);
      if (link) {
        showApp(link.appId, link.args);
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
  }, [showApp, execute]);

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
      // The plain view keeps the desk mounted. Its keys are not the desk's.
      if (!deskShowing()) {
        return;
      }
      const current = modeRef.current;
      const action = event.defaultPrevented ? null : keyAction(event, current?.mode ?? null);
      if (!action) {
        return;
      }
      if (action.type === 'leave') {
        setModeState(null);
        return;
      }
      if (action.type === 'help' && isTyping(event.target)) {
        return;
      }
      const focused = topWindow(stateRef.current);
      switch (action.type) {
        case 'help':
          setHelpOpen(true);
          break;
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
        case 'float':
          if (focused) {
            dispatch({ type: 'toggleFloat', id: focused.id });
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
        case 'place':
          if (current) {
            dispatch({ type: 'place', id: current.id, place: action.place });
          }
          break;
        case 'cancel':
          if (current) {
            dispatch({ type: 'setGeometry', id: current.id, geometry: current.origin });
          }
          setModeState(null);
          announce('Move cancelled.');
          break;
        case 'drop':
          setModeState(null);
          announce('Window placed.');
          break;
        default:
          break;
      }
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [closeWindow, toggleMode, requestFocus, openLauncher, announce]);

  /** The skip link: keyboard focus to the dock's Tab stop. */
  const skipToDock = useCallback(() => {
    document.querySelector<HTMLElement>('.os-dock [tabindex="0"]')?.focus();
  }, []);

  const closeHelp = useCallback(() => {
    setHelpOpen(false);
    helpButton.current?.focus();
  }, []);

  const placement = layout(state);
  const tabs = placement.tabs;

  return (
    <div className="os-shell" data-theme={theme}>
      <Wallpaper />

      {/* The first Tab stop. It shows only while it has keyboard focus. */}
      <button type="button" className="os-skip btn" onClick={skipToDock}>
        Skip to dock
      </button>

      <StatusBar
        reducedMotion={reducedMotion}
        themeOpen={themeOpen}
        themeButton={themeButton}
        onThemes={() => setThemeOpen((open) => !open)}
        onReset={resetDesk}
        onPlain={() => setView('plain')}
        onContact={() => openApp('contact')}
        onHelp={() => setHelpOpen((open) => !open)}
        helpOpen={helpOpen}
        helpButton={helpButton}
      />

      <main className="os-desk" ref={desk} aria-label="Desk">
        <DesktopIcons onOpen={openApp} />
        {state.windows.map((win) => {
          const placed = placement.placed.get(win.id);
          return placed ? (
            <Window
              key={win.id}
              win={win}
              placed={placed}
              focused={win.id === top?.id}
            mode={mode?.id === win.id ? mode.mode : null}
            animate={booted.current}
            os={os}
            dispatch={dispatch}
              onClose={closeWindow}
              onMode={toggleMode}
            />
          ) : null;
        })}
        {tabs ? (
          <div
            className="os-tabstrip"
            role="group"
            aria-label="Windows in the last tile"
            style={{
              left: tabs.rect.x,
              top: tabs.rect.y,
              width: tabs.rect.width,
              height: tabs.rect.height,
              zIndex: findWindow(state, tabs.shown)?.z ?? 1,
            }}
          >
            {tabs.ids.map((id) => {
              const win = findWindow(state, id);
              return win ? (
                <button
                  key={id}
                  type="button"
                  className="os-tabstrip__tab"
                  aria-pressed={id === tabs.shown}
                  data-focused={id === top?.id}
                  onClick={() => focusWindow(id)}
                >
                  {win.title}
                </button>
              ) : null;
            })}
          </div>
        ) : null}
        {state.windows.length === 0 ? (
          <div className="os-desk__empty">
            <p>No open windows. Open a section from the dock below, or reset the desk.</p>
            <button type="button" className="btn" onClick={resetDesk}>
              Reset desk
            </button>
          </div>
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

      {helpOpen ? <HelpDialog onClose={closeHelp} /> : null}

      {themeOpen ? (
        <ThemePanel theme={theme} onPick={changeTheme} onClose={closeThemes} anchor={themeButton} />
      ) : null}

      <Toasts toasts={toasts} onDismiss={dismissToast} />

      <div className="os-live visually-hidden" role="status" aria-live="polite">
        {/* A new element each time, so a repeated message is read again. */}
        <span key={live.count}>{live.text}</span>
      </div>
    </div>
  );
}
