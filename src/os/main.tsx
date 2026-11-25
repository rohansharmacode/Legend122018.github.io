/*
 * Entry point of the OS bundle. boot.ts loads this file with a dynamic import.
 * Nothing here runs on a phone unless the visitor asks for the desktop view.
 *
 * The desk is mounted once and stays mounted while the plain view shows, so running
 * demos keep their state. Each later mount() call tells the shell it is on screen again.
 */
import { StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import '../styles/os.css';
import { Shell } from './shell/index';
import type { ViewMode } from './types';

export interface MountOptions {
  setView: (view: ViewMode) => void;
  /** Move keyboard focus to the top window once the desk is up. Off at page load. */
  takeFocus?: boolean;
}

export type ShowListener = (takeFocus: boolean) => void;

let reactRoot: Root | null = null;
const showListeners = new Set<ShowListener>();

/** The shell listens here to hear that the desk is on screen again. */
function onShow(listener: ShowListener): () => void {
  showListeners.add(listener);
  return () => showListeners.delete(listener);
}

/** Mount the shell into the given element. Called again, it only says the desk is back. */
export function mount(container: HTMLElement, options: MountOptions): void {
  if (reactRoot) {
    for (const listener of showListeners) {
      listener(options.takeFocus === true);
    }
    return;
  }
  reactRoot = createRoot(container);
  reactRoot.render(
    <StrictMode>
      <Shell setView={options.setView} takeFocus={options.takeFocus === true} onShow={onShow} />
    </StrictMode>,
  );
}

export function unmount(): void {
  reactRoot?.unmount();
  reactRoot = null;
}
