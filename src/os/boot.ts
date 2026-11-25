/*
 * Boot script for the page. It is small on purpose: phones run only this file.
 * It picks a view, then loads the OS bundle (main.tsx) only when the OS view is wanted.
 * The plain page works without this script.
 *
 * Addresses and history:
 *   /?view=plain   the plain view, whatever is stored. Not stored.
 *   /#/app/<id>    on a desktop, the desk, whatever is stored. Not stored.
 * Each history entry carries the view it showed. A switch by the visitor adds an entry,
 * so Back returns to the other view. The desk stays mounted while the plain view shows,
 * so its windows and demos are still there when the visitor comes back.
 */
import type { ViewMode } from './types';
import { DESKTOP_QUERY, VIEW_KEY, chooseView, parseStoredView } from './view';

type OsModule = typeof import('./main');

const root = document.documentElement;
const plainRoot = document.getElementById('plain-root');
const osRoot = document.getElementById('os-root');
const desktopButton = document.getElementById('desktop-view');

/** The query that names the plain view in the address. */
const PLAIN_SEARCH = '?view=plain';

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

/** Show the plain page. The desk stays mounted, hidden and inert. */
function showPlain(): void {
  root.dataset.view = 'plain';
  if (plainRoot) {
    plainRoot.hidden = false;
    plainRoot.inert = false;
  }
  if (osRoot) {
    osRoot.hidden = true;
    osRoot.inert = true;
  }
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
  osRoot.inert = false;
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

function show(view: ViewMode, takeFocus: boolean): void {
  if (view === 'os') {
    void showOs(takeFocus);
    return;
  }
  showPlain();
  if (takeFocus) {
    // Keep keyboard users in a known place after the OS view goes away.
    desktopButton?.focus();
  }
}

/** The address of a view: the plain view has its own query, the desk has none. */
function addressOf(view: ViewMode): string {
  const path = window.location.pathname;
  return view === 'plain' ? `${path}${PLAIN_SEARCH}` : path;
}

/** Switch view without a reload, remember the choice and add a history entry. */
export function setView(view: ViewMode): void {
  if (root.dataset.view === view) {
    return;
  }
  store(view);
  window.history.pushState({ view }, '', addressOf(view));
  show(view, true);
}

// Back and Forward: an entry made by this script names its view.
window.addEventListener('popstate', (event) => {
  const wanted = parseStoredView((event.state as { view?: string } | null)?.view);
  if (wanted && wanted !== root.dataset.view) {
    store(wanted);
    show(wanted, true);
  }
});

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
const askedPlain = new URLSearchParams(window.location.search).get('view') === 'plain';
const askedDesk = desktop && window.location.hash.startsWith('#/app/');

let first: ViewMode;
if (askedPlain) {
  first = 'plain';
} else if (askedDesk) {
  first = 'os';
} else {
  first = chooseView({ stored: readStored(), desktop });
}

const state: unknown = window.history.state;
window.history.replaceState(
  { ...(typeof state === 'object' && state !== null ? state : {}), view: first },
  '',
);
show(first, false);
