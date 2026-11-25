/*
 * Boot script for the page. It is small on purpose: phones run only this file.
 * It picks a view, then loads the OS bundle (main.tsx) only when the OS view is wanted.
 * The plain page works without this script.
 */
import type { ViewMode } from './types';
import { DESKTOP_QUERY, VIEW_KEY, chooseView, parseStoredView } from './view';

type OsModule = typeof import('./main');

const root = document.documentElement;
const plainRoot = document.getElementById('plain-root');
const osRoot = document.getElementById('os-root');
const desktopButton = document.getElementById('desktop-view');

let osModule: OsModule | null = null;

function readStored(): ViewMode | null {
  try {
    return parseStoredView(window.localStorage.getItem(VIEW_KEY));
  } catch {
    // Storage can be blocked. Treat that as "no choice made".
    return null;
  }
}

function store(view: ViewMode): void {
  try {
    window.localStorage.setItem(VIEW_KEY, view);
  } catch {
    // Nothing to do. The choice lasts for this page load only.
  }
}

function showPlain(): void {
  root.dataset.view = 'plain';
  if (plainRoot) {
    plainRoot.hidden = false;
    plainRoot.inert = false;
  }
  if (osRoot) {
    osRoot.hidden = true;
  }
  osModule?.unmount();
}

/**
 * Show the desk. `takeFocus` is true when the visitor asked for it: the plain page goes
 * inert, so focus must move to the desk or it is lost. At page load focus is left alone.
 */
async function showOs(takeFocus: boolean): Promise<void> {
  if (!plainRoot || !osRoot) {
    return;
  }
  root.dataset.view = 'os';
  plainRoot.inert = true;
  plainRoot.hidden = true;
  osRoot.hidden = false;
  try {
    osModule ??= await import('./main');
    // The visitor may have switched back while the bundle was loading.
    if (root.dataset.view === 'os') {
      osModule.mount(osRoot, { setView, takeFocus });
    }
  } catch {
    // If the bundle fails to load, the plain page is still complete.
    showPlain();
  }
}

/** Switch view without a reload and remember the choice. */
export function setView(view: ViewMode): void {
  store(view);
  if (view === 'os') {
    void showOs(true);
    return;
  }
  // The address named a desk window. It means nothing on the plain page.
  if (window.location.hash.startsWith('#/app/')) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  showPlain();
  // Keep keyboard users in a known place after the OS view goes away.
  desktopButton?.focus();
}

// Alt+P switches view from either side. The key is matched by position, not by letter.
window.addEventListener('keydown', (event) => {
  if (event.altKey && !event.ctrlKey && !event.metaKey && event.code === 'KeyP') {
    event.preventDefault();
    setView(root.dataset.view === 'os' ? 'plain' : 'os');
  }
});

if (desktopButton) {
  // The button is hidden in the HTML, so it never shows when scripting is off.
  desktopButton.hidden = false;
  desktopButton.addEventListener('click', () => setView('os'));
}

const desktop = typeof window.matchMedia === 'function' && window.matchMedia(DESKTOP_QUERY).matches;

if (chooseView({ stored: readStored(), desktop }) === 'os') {
  void showOs(false);
} else {
  showPlain();
}
