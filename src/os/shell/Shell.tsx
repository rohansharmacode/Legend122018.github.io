/*
 * STUB SHELL. The shell coder replaces everything in this folder.
 *
 * What works: a status bar, windows that open, focus and close, lazy app loading,
 * a live region for announcements, the "Plain view" button and deep links.
 * What is missing: move, resize, snap, maximise, the command line, the shortcut list
 * and saved layouts. See ARCHITECTURE.md for the accessibility baseline.
 *
 * The only things other code relies on are the Shell export and its props.
 */
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type LazyExoticComponent,
} from 'react';
import { identity } from '../../content/site';
import { getApp, registry } from '../registry';
import type { AppArgs, AppComponent, AppId, OsApi, ViewMode } from '../types';
import { parseDeepLink } from './deeplink';
import './shell.css';

export interface ShellProps {
  setView: (view: ViewMode) => void;
}

interface WindowState {
  /** One window per app in this stub, so the app id is also the window id. */
  id: string;
  appId: AppId;
  title: string;
  args?: AppArgs;
  /** Stacking order. The highest number is on top. */
  order: number;
  /** Position in the open sequence. It sets the cascade offset. */
  slot: number;
}

const lazyApps = new Map<AppId, LazyExoticComponent<AppComponent>>();

function lazyApp(id: AppId): LazyExoticComponent<AppComponent> {
  let component = lazyApps.get(id);
  if (!component) {
    component = lazy(getApp(id).load);
    lazyApps.set(id, component);
  }
  return component;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function initialLink() {
  return parseDeepLink(window.location.hash) ?? { appId: 'home' as const };
}

export function Shell({ setView }: ShellProps) {
  const [windows, setWindows] = useState<WindowState[]>([]);
  const [message, setMessage] = useState('');
  const counter = useRef(0);
  const focusNext = useRef<string | null>(null);

  const openApp = useCallback((appId: AppId, args?: AppArgs) => {
    counter.current += 1;
    const order = counter.current;
    focusNext.current = appId;
    setWindows((current) => {
      const existing = current.find((item) => item.id === appId);
      if (existing) {
        return current.map((item) =>
          item.id === appId ? { ...item, order, ...(args ? { args } : {}) } : item,
        );
      }
      const created: WindowState = {
        id: appId,
        appId,
        title: getApp(appId).title,
        order,
        slot: current.length,
        ...(args ? { args } : {}),
      };
      return [...current, created];
    });
  }, []);

  const closeWindow = useCallback((windowId: string) => {
    setWindows((current) => current.filter((item) => item.id !== windowId));
  }, []);

  const focusWindow = useCallback((windowId: string) => {
    counter.current += 1;
    const order = counter.current;
    setWindows((current) =>
      current.map((item) => (item.id === windowId ? { ...item, order } : item)),
    );
  }, []);

  const setTitle = useCallback((windowId: string, title: string) => {
    setWindows((current) =>
      current.map((item) => (item.id === windowId ? { ...item, title } : item)),
    );
  }, []);

  const os = useMemo<OsApi>(
    () => ({
      openApp,
      closeWindow,
      focusWindow,
      setTitle,
      announce: setMessage,
      setView,
      reducedMotion: prefersReducedMotion(),
    }),
    [openApp, closeWindow, focusWindow, setTitle, setView],
  );

  // Open the deep-linked app, or Home, and follow later hash changes.
  useEffect(() => {
    const first = initialLink();
    openApp(first.appId, first.args);
    const onHashChange = () => {
      const link = parseDeepLink(window.location.hash);
      if (link) {
        openApp(link.appId, link.args);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [openApp]);

  // Move keyboard focus to a window that was just opened or raised from the bar.
  useEffect(() => {
    const target = focusNext.current;
    if (target) {
      focusNext.current = null;
      document.getElementById(`window-${target}`)?.focus();
    }
  }, [windows]);

  return (
    <div className="os-shell">
      <header className="os-bar">
        <h1 className="os-bar__name">{identity.name}</h1>
        <nav className="os-bar__apps" aria-label="Apps">
          {registry.map((app) => (
            <button key={app.id} type="button" className="btn" onClick={() => openApp(app.id)}>
              {app.title}
            </button>
          ))}
        </nav>
        <button type="button" className="btn" onClick={() => setView('plain')}>
          Plain view
        </button>
      </header>

      <main className="os-desk" aria-label="Desktop">
        {windows.map((item) => {
          const App = lazyApp(item.appId);
          const size = getApp(item.appId).defaultSize;
          const titleId = `window-${item.id}-title`;
          return (
            <section
              key={item.id}
              id={`window-${item.id}`}
              className="os-window"
              role="dialog"
              aria-labelledby={titleId}
              tabIndex={-1}
              style={{
                zIndex: item.order,
                top: 24 + item.slot * 28,
                left: 24 + item.slot * 28,
                width: size.width,
                height: size.height,
              }}
              onPointerDown={() => focusWindow(item.id)}
            >
              <header className="os-window__bar">
                <h2 id={titleId} className="os-window__title">
                  {item.title}
                </h2>
                <button
                  type="button"
                  className="btn"
                  aria-label={`Close ${item.title}`}
                  onClick={() => closeWindow(item.id)}
                >
                  Close
                </button>
              </header>
              <div className="os-window__body">
                <Suspense fallback={<p>Loading.</p>}>
                  {item.args ? (
                    <App windowId={item.id} os={os} args={item.args} />
                  ) : (
                    <App windowId={item.id} os={os} />
                  )}
                </Suspense>
              </div>
            </section>
          );
        })}
      </main>

      <div className="visually-hidden" role="status" aria-live="polite">
        {message}
      </div>
    </div>
  );
}
