/*
 * Helpers for app unit tests. Import from test files only.
 *
 *   const { os } = renderApp(ChessApp, { args: { replay: 'semi-final' } });
 *   expect(os.setTitle).toHaveBeenCalled();
 */
import { render, type RenderResult } from '@testing-library/react';
import { vi, type Mock } from 'vitest';
import type { AppArgs, AppComponent, AppId, OsApi, ViewMode } from './types';

/** An OsApi where every method is a Vitest mock. */
export interface MockOsApi extends OsApi {
  openApp: Mock<(id: AppId, args?: AppArgs) => void>;
  closeWindow: Mock<(windowId: string) => void>;
  focusWindow: Mock<(windowId: string) => void>;
  setTitle: Mock<(windowId: string, title: string) => void>;
  announce: Mock<(message: string) => void>;
  setView: Mock<(view: ViewMode) => void>;
}

export function createMockOs(overrides: Partial<OsApi> = {}): MockOsApi {
  const base: MockOsApi = {
    openApp: vi.fn<(id: AppId, args?: AppArgs) => void>(),
    closeWindow: vi.fn<(windowId: string) => void>(),
    focusWindow: vi.fn<(windowId: string) => void>(),
    setTitle: vi.fn<(windowId: string, title: string) => void>(),
    announce: vi.fn<(message: string) => void>(),
    setView: vi.fn<(view: ViewMode) => void>(),
    reducedMotion: false,
  };
  return Object.assign(base, overrides);
}

export interface RenderAppOptions {
  windowId?: string;
  args?: AppArgs;
  /** Pass a mock made with createMockOs to set reducedMotion or replace a method. */
  os?: MockOsApi;
  /** An element already in the page to render into, for example a stand-in window frame. */
  container?: HTMLElement;
}

export interface RenderAppResult extends RenderResult {
  os: MockOsApi;
  windowId: string;
}

/** Render an app the way the shell does, with a mock OsApi. */
export function renderApp(App: AppComponent, options: RenderAppOptions = {}): RenderAppResult {
  const os = options.os ?? createMockOs();
  const windowId = options.windowId ?? 'test-window';
  const props = options.args ? { windowId, os, args: options.args } : { windowId, os };
  const result = render(
    <App {...props} />,
    options.container ? { container: options.container } : undefined,
  );
  return Object.assign(result, { os, windowId });
}
