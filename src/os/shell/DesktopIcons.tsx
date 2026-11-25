/*
 * Desktop icons: a column of files and folders from the desk tree.
 * One click or Enter opens. A file opens in the Listing. A folder opens the Cabinet there.
 * The list is one Tab stop. Up, Down, Home and End move inside it.
 */
import { useRef, useState, type KeyboardEvent } from 'react';
import { getApp } from '../registry';
import { findNode, type DeskNode } from '../shared/deskTree';
import { PixelIcon } from '../shared/PixelIcon';
import { PIXEL_ICONS } from '../shared/pixelArt';
import type { AppId } from '../types';
import { rovingIndex } from './roving';

/** Paths in the desk tree, in the order of the column. */
export const DESKTOP_PATHS: readonly string[] = [
  'tearsheet.txt',
  'book',
  'tape',
  'wire.txt',
  'colophon.txt',
];

/** The app that opens a node: the Cabinet for a folder, the Listing for a file. */
export function appForNode(node: DeskNode): AppId {
  return node.kind === 'folder' ? 'files' : 'viewer';
}

export interface DesktopIconsProps {
  onOpen: (node: DeskNode) => void;
}

export function DesktopIcons({ onOpen }: DesktopIconsProps) {
  const nodes = DESKTOP_PATHS.flatMap((path) => findNode(path) ?? []);
  const [stop, setStop] = useState(0);
  const list = useRef<HTMLUListElement>(null);

  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    const next = rovingIndex(event.key, stop, nodes.length, 'vertical');
    if (next === null) {
      return;
    }
    event.preventDefault();
    setStop(next);
    list.current?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus();
  };

  return (
    <ul ref={list} className="os-icons" aria-label="Desktop icons" onKeyDown={onKeyDown}>
      {nodes.map((node, index) => (
        <li key={node.path}>
          <button
            type="button"
            className="os-desk-icon"
            tabIndex={stop === index ? 0 : -1}
            onFocus={() => setStop(index)}
            onClick={() => onOpen(node)}
          >
            <PixelIcon
              art={node.kind === 'folder' ? PIXEL_ICONS.folder : PIXEL_ICONS.file}
              size={48}
            />
            <span className="os-desk-icon__label">
              {node.name}
              <span className="visually-hidden">
                {`, ${node.kind}: open in ${getApp(appForNode(node)).title}`}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
