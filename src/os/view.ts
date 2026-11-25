/*
 * Pure logic for choosing between the plain page and the OS view.
 * No DOM access here, so it is easy to test. boot.ts does the DOM work.
 */
import type { ViewMode } from './types';

/** localStorage key that holds the visitor's choice. */
export const VIEW_KEY = 'view';

/** The OS view is the default only on wide screens with a mouse or trackpad. */
export const DESKTOP_QUERY = '(min-width: 1024px) and (pointer: fine)';

/** Turn a raw stored value into a view mode. Anything unknown gives null. */
export function parseStoredView(value: string | null | undefined): ViewMode | null {
  return value === 'os' || value === 'plain' ? value : null;
}

export interface ViewInput {
  /** The stored choice, or null when the visitor has not chosen. */
  stored: ViewMode | null;
  /** True when DESKTOP_QUERY matches. */
  desktop: boolean;
}

/** A stored choice always wins. Without one, only desktops get the OS view. */
export function chooseView({ stored, desktop }: ViewInput): ViewMode {
  if (stored !== null) {
    return stored;
  }
  return desktop ? 'os' : 'plain';
}
