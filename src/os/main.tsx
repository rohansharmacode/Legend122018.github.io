/*
 * Entry point of the OS bundle. boot.ts loads this file with a dynamic import.
 * Nothing here runs on a phone unless the visitor asks for the desktop view.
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

let reactRoot: Root | null = null;

/** Mount the shell into the given element. Calling it twice does nothing. */
export function mount(container: HTMLElement, options: MountOptions): void {
  if (reactRoot) {
    return;
  }
  reactRoot = createRoot(container);
  reactRoot.render(
    <StrictMode>
      <Shell setView={options.setView} takeFocus={options.takeFocus === true} />
    </StrictMode>,
  );
}

export function unmount(): void {
  reactRoot?.unmount();
  reactRoot = null;
}
