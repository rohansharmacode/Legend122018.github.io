/*
 * The dock: the Menu tile and one labelled tile for each app in dockOrder.ts.
 * Every tile shows its name under the icon at all times. No hover is needed.
 * It is a toolbar and one Tab stop. Left, Right, Home and End move inside it.
 * A bar under a tile marks a running app. It is wider on the focused one.
 */
import { useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { getApp } from '../registry';
import type { AppId } from '../types';
import { DOCK_APPS, DOCK_GROUPS } from './dockOrder';
import { AppIcon } from './icons';
import { rovingIndex } from './roving';
import type { Win } from './wm';

/** The first app of each group. A rule comes before it. */
const GROUP_STARTS = new Set(DOCK_GROUPS.map((group) => group[0]));

export const MENU_NAME = 'Menu';
export const MENU_WORD = 'GO';

/**
 * The accessible name of a dock tile: the name the tile shows, then whether the app is
 * running, for example "Summary, running". The tag is not on the tile, so it is not read.
 */
export function dockLabel(title: string, running: boolean): string {
  return running ? `${title}, running` : title;
}

export interface DockProps {
  windows: readonly Win[];
  /** Id of the focused window, if any. */
  focusedId: string | undefined;
  launcherOpen: boolean;
  launcherButton: RefObject<HTMLButtonElement | null>;
  onLauncher: () => void;
  onOpen: (appId: AppId) => void;
}

export function Dock(props: DockProps) {
  const { windows, focusedId, launcherOpen, launcherButton, onLauncher, onOpen } = props;
  // Index of the tile that holds the Tab stop. 0 is the Menu tile.
  const [stop, setStop] = useState(0);
  const bar = useRef<HTMLDivElement>(null);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    const next = rovingIndex(event.key, stop, DOCK_APPS.length + 1, 'horizontal');
    if (next === null) {
      return;
    }
    event.preventDefault();
    setStop(next);
    bar.current?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus();
  };

  return (
    <div
      ref={bar}
      className="os-dock"
      role="toolbar"
      aria-label="Dock"
      aria-orientation="horizontal"
      onKeyDown={onKeyDown}
    >
      <button
        ref={launcherButton}
        type="button"
        className="os-dock__tile os-dock__tile--go"
        tabIndex={stop === 0 ? 0 : -1}
        aria-label={MENU_NAME}
        aria-keyshortcuts="Control+K"
        aria-expanded={launcherOpen}
        onFocus={() => setStop(0)}
        onClick={onLauncher}
      >
        <span className="os-dock__go" aria-hidden="true">
          {MENU_WORD}
        </span>
        <span className="os-dock__label">{MENU_NAME}</span>
      </button>
      {DOCK_APPS.map((id, index) => {
        const app = getApp(id);
        const running = windows.some((win) => win.appId === id);
        const focused = running && focusedId === id;
        return (
          <span key={id} className="os-dock__slot">
            {GROUP_STARTS.has(id) ? <span className="os-dock__rule" /> : null}
            <button
              type="button"
              className="os-dock__tile"
              tabIndex={stop === index + 1 ? 0 : -1}
              aria-label={dockLabel(app.title, running)}
              data-app={id}
              data-running={running}
              data-focused={focused}
              onFocus={() => setStop(index + 1)}
              onClick={() => onOpen(id)}
            >
              <AppIcon id={id} size={32} />
              <span className="os-dock__label">{app.title}</span>
              {running ? <span className="os-dock__run" /> : null}
            </button>
          </span>
        );
      })}
    </div>
  );
}
