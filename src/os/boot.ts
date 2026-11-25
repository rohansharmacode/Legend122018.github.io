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

async function showOs(): Promise<void> {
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
      osModule.mount(osRoot, { setView });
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
    void showOs();
    return;
  }
  showPlain();
  // Keep keyboard users in a known place after the OS view goes away.
  desktopButton?.focus();
}

if (desktopButton) {
  // The button is hidden in the HTML, so it never shows when scripting is off.
  desktopButton.hidden = false;
  desktopButton.addEventListener('click', () => setView('os'));
}

const desktop = typeof window.matchMedia === 'function' && window.matchMedia(DESKTOP_QUERY).matches;

if (chooseView({ stored: readStored(), desktop }) === 'os') {
  void showOs();
} else {
  showPlain();
}
