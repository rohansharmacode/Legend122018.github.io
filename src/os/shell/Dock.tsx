/*
 * The dock: the launcher tile and one pixel icon button for each app.
 * It is a toolbar and one Tab stop. Left, Right, Home and End move inside it.
 * A bar under a tile marks a running app. It is wider on the focused one.
 * The label of a tile shows on hover and on keyboard focus. Esc hides it.
 */
import { useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { getApp } from '../registry';
import type { AppId } from '../types';
import { AppIcon } from './icons';
import { rovingIndex } from './roving';
import type { Win } from './wm';

/** Dock order, in groups. A rule is drawn between groups. Every app is here once. */
export const DOCK_GROUPS: readonly (readonly AppId[])[] = [
  ['home', 'terminal', 'files', 'viewer'],
  ['results', 'orderbook', 'chess', 'orbit'],
  ['contact'],
];

const DOCK_APPS: readonly AppId[] = DOCK_GROUPS.flat();
/** The first app of each group. A rule comes before it. */
const GROUP_STARTS = new Set(DOCK_GROUPS.map((group) => group[0]));

export const LAUNCHER_NAME = 'Launcher';
export const LAUNCHER_WORD = 'GO';

/** The accessible name of a dock tile, for example "Market Maker, MM, running". */
export function dockLabel(title: string, mnemonic: string, running: boolean): string {
  return running ? `${title}, ${mnemonic}, running` : `${title}, ${mnemonic}`;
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
  // Index of the tile that holds the Tab stop. 0 is the launcher tile.
  const [stop, setStop] = useState(0);
  const [tipsHidden, setTipsHidden] = useState(false);
  const bar = useRef<HTMLDivElement>(null);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    if (event.key === 'Escape') {
      setTipsHidden(true);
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

  const showTips = () => setTipsHidden(false);

  return (
    <div
      ref={bar}
      className="os-dock"
      role="toolbar"
      aria-label="Dock"
      aria-orientation="horizontal"
      data-tips={tipsHidden ? 'off' : 'on'}
      onKeyDown={onKeyDown}
      onPointerLeave={showTips}
    >
      <button
        ref={launcherButton}
        type="button"
        className="os-dock__tile os-dock__tile--go"
        tabIndex={stop === 0 ? 0 : -1}
        aria-label={LAUNCHER_NAME}
        aria-expanded={launcherOpen}
        onFocus={() => {
          setStop(0);
          showTips();
        }}
        onClick={onLauncher}
      >
        <span aria-hidden="true">{LAUNCHER_WORD}</span>
        <span className="os-dock__tip" aria-hidden="true">
          {LAUNCHER_NAME}
          <span className="os-dock__code">{LAUNCHER_WORD}</span>
        </span>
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
              aria-label={dockLabel(app.title, app.mnemonic, running)}
              data-app={id}
              data-running={running}
              data-focused={focused}
              onFocus={() => {
                setStop(index + 1);
                showTips();
              }}
              onClick={() => onOpen(id)}
            >
              <AppIcon id={id} size={32} />
              {running ? <span className="os-dock__run" /> : null}
              <span className="os-dock__tip" aria-hidden="true">
                {app.title}
                <span className="os-dock__code">{app.mnemonic}</span>
              </span>
            </button>
          </span>
        );
      })}
    </div>
  );
}
