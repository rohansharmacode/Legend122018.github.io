/*
 * The contract between the OS shell and its apps.
 * This file is shared. Do not change it without telling every coder.
 */
import type { ComponentType } from 'react';

/** Every app id. Each one has a folder at src/os/apps/<id>/. */
export const APP_IDS = [
  'home',
  'terminal',
  'files',
  'viewer',
  'results',
  'experience',
  'orderbook',
  'chess',
  'orbit',
  'contact',
] as const;

export type AppId = (typeof APP_IDS)[number];

export type ViewMode = 'plain' | 'os';

export type AppArgs = Record<string, string>;

/** What the shell gives to every app. */
export interface OsApi {
  /** Open an app in a window, or focus it when it is already open. */
  openApp(id: AppId, args?: AppArgs): void;
  closeWindow(windowId: string): void;
  focusWindow(windowId: string): void;
  /** Change the text in the title bar of a window. */
  setTitle(windowId: string, title: string): void;
  /** Send a short message to screen readers through a polite live region. */
  announce(message: string): void;
  /** Switch between the plain page and the OS view. */
  setView(view: ViewMode): void;
  /** True when the visitor asked for reduced motion. Apps must not animate when this is true. */
  reducedMotion: boolean;
}

/** Props for the default export of src/os/apps/<id>/index.tsx. */
export interface AppProps {
  windowId: string;
  args?: AppArgs;
  os: OsApi;
}

export type AppComponent = ComponentType<AppProps>;

export interface Size {
  width: number;
  height: number;
}

/** One row of the app registry. */
export interface AppDefinition {
  id: AppId;
  /** Window title, dock label and Menu entry. One plain name everywhere. */
  title: string;
  /** Short upper case tag, for example "CHESS". Shown beside the name and accepted as a word. */
  mnemonic: string;
  /** Size in CSS pixels when the window first opens. */
  defaultSize: Size;
  /** Smallest size the window may take. */
  minSize: Size;
  /** Lazy import, so each app is its own chunk. */
  load: () => Promise<{ default: AppComponent }>;
}

export function isAppId(value: string): value is AppId {
  return (APP_IDS as readonly string[]).includes(value);
}
