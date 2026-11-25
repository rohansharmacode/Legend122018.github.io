/*
 * Desktop icons: a column of shortcuts. Each opens the same window as the dock tile of the
 * same name. "About this site" opens the Reader on the file that says how the site is built.
 * One click or Enter opens. The list is one Tab stop. Up, Down, Home and End move inside it.
 */
import { useRef, useState, type KeyboardEvent } from 'react';
import { getApp } from '../registry';
import { ABOUT_PATH } from '../shared/deskTree';
import { PixelIcon } from '../shared/PixelIcon';
import { PIXEL_ICONS } from '../shared/pixelArt';
import type { AppArgs, AppId } from '../types';
import { rovingIndex } from './roving';

export interface Shortcut {
  /** The plain name on the icon. */
  name: string;
  appId: AppId;
  args?: AppArgs;
}

function app(id: AppId): Shortcut {
  return { name: getApp(id).title, appId: id };
}

/** The column, top to bottom. */
export const SHORTCUTS: readonly Shortcut[] = [
  app('home'),
  app('results'),
  app('experience'),
  app('contact'),
  { name: 'About this site', appId: 'viewer', args: { path: ABOUT_PATH } },
];

export interface DesktopIconsProps {
  onOpen: (appId: AppId, args?: AppArgs) => void;
}

export function DesktopIcons({ onOpen }: DesktopIconsProps) {
  const [stop, setStop] = useState(0);
  const list = useRef<HTMLUListElement>(null);

  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    const next = rovingIndex(event.key, stop, SHORTCUTS.length, 'vertical');
    if (next === null) {
      return;
    }
    event.preventDefault();
    setStop(next);
    list.current?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus();
  };

  return (
    <ul ref={list} className="os-icons" aria-label="Desktop icons" onKeyDown={onKeyDown}>
      {SHORTCUTS.map((shortcut, index) => (
        <li key={shortcut.name}>
          <button
            type="button"
            className="os-desk-icon"
            tabIndex={stop === index ? 0 : -1}
            onFocus={() => setStop(index)}
            onClick={() => onOpen(shortcut.appId, shortcut.args)}
          >
            <PixelIcon
              art={shortcut.appId === 'viewer' ? PIXEL_ICONS.file : PIXEL_ICONS[shortcut.appId]}
              size={48}
            />
            <span className="os-desk-icon__label">
              {shortcut.name}
              <span className="visually-hidden">, shortcut</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
