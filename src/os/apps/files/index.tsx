/*
 * Files: a file manager over the virtual desk tree.
 * One pane with role="tree". One click or Enter on a file opens it in the Reader.
 * One click on a folder opens or closes it.
 * A status line pinned to the bottom names the selected row and gives the same actions as buttons.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { getApp } from '../../registry';
import type { AppProps } from '../../types';
import { DEMO_LABELS } from '../../shared/copy';
import { pressKey, toggleFolder, visibleRows, type TreeRow, type TreeState } from './nav';
import { ROOT_LABEL, deskTree, findNode, instrumentForFile, type DeskFile } from '../../shared/deskTree';
import './files.css';

const FIRST_FOLDER = deskTree.find((node) => node.kind === 'folder');

const INITIAL: TreeState = {
  expanded: new Set(FIRST_FOLDER ? [FIRST_FOLDER.path] : []),
  selected: deskTree[0]?.path ?? '',
};

/**
 * The tree as it opens. With args.path Files opens at that folder or file:
 * the folder is expanded (for a file, the folder that holds it) and the row is selected.
 * An unknown path gives the usual start.
 */
export function initialTree(path: string | undefined): TreeState {
  const node = path ? findNode(path) : undefined;
  if (!node) {
    return INITIAL;
  }
  const folder = node.kind === 'folder' ? node.path : node.path.split('/').slice(0, -1).join('/');
  return { expanded: new Set(folder ? [folder] : []), selected: node.path };
}

export default function FilesApp({ args, os }: AppProps) {
  const [state, setState] = useState<TreeState>(() => initialTree(args?.path));
  const items = useRef(new Map<string, HTMLLIElement>());
  const treeRef = useRef<HTMLUListElement>(null);

  const rows = visibleRows(deskTree, state.expanded);
  const selected = findNode(state.selected);
  const selectedFile = selected?.kind === 'file' ? selected : undefined;
  const demo = selectedFile ? instrumentForFile(selectedFile)?.project.app : undefined;

  // Keep keyboard focus on the selected row while the visitor is working inside the tree.
  useEffect(() => {
    if (treeRef.current?.contains(document.activeElement)) {
      items.current.get(state.selected)?.focus();
    }
  }, [state.selected]);

  const openFile = (file: DeskFile) => {
    os.openApp('viewer', { path: file.path });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    // Leave chords to the shell and the browser.
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    const result = pressKey(deskTree, state, event.key);
    if (!result.handled) {
      return;
    }
    event.preventDefault();
    setState(result.state);
    if (result.open) {
      openFile(result.open);
    }
  };

  const onRowClick = (row: TreeRow) => {
    const next = { ...state, selected: row.node.path };
    setState(row.node.kind === 'folder' ? toggleFolder(next, row.node.path) : next);
    items.current.get(row.node.path)?.focus();
    if (row.node.kind === 'file') {
      openFile(row.node);
    }
  };

  const renderRow = (row: TreeRow) => {
    const { node } = row;
    const isFolder = node.kind === 'folder';
    const isOpen = isFolder && state.expanded.has(node.path);
    const isSelected = node.path === state.selected;
    const label = isFolder ? `${node.name}/` : node.name;
    return (
      <li
        key={node.path}
        ref={(element) => {
          if (element) {
            items.current.set(node.path, element);
          } else {
            items.current.delete(node.path);
          }
        }}
        role="treeitem"
        aria-level={row.level}
        aria-posinset={row.position}
        aria-setsize={row.setSize}
        aria-selected={isSelected}
        // A row is named by its own name and note, so the note is spoken as the selection
        // moves. A folder is not named by the files inside it.
        aria-label={`${label}, ${node.note}`}
        {...(isFolder ? { 'aria-expanded': isOpen } : {})}
        tabIndex={isSelected ? 0 : -1}
        className="files-item"
      >
        <span
          className="files-row"
          data-level={row.level}
          onClick={() => onRowClick(row)}
        >
          <span className="files-row__mark" aria-hidden="true">
            {isFolder ? (isOpen ? 'v' : '>') : ''}
          </span>
          <span className="files-row__name">{label}</span>
          <span className={isFolder ? 'files-row__note' : 'files-row__note files-row__note--file'}>
            {node.note}
          </span>
        </span>
        {isFolder && isOpen && (
          <ul role="group" className="files-group">
            {rows.filter((child) => child.parent === node.path).map(renderRow)}
          </ul>
        )}
      </li>
    );
  };

  return (
    <section className="files-app">
      <h2 className="visually-hidden">{getApp('files').title}</h2>
      <p className="files-path">{ROOT_LABEL}</p>

      <ul
        ref={treeRef}
        role="tree"
        aria-label={`Files in ${ROOT_LABEL}`}
        className="files-tree"
        onKeyDown={onKeyDown}
      >
        {rows.filter((row) => row.level === 1).map(renderRow)}
      </ul>

      <div className="files-status">
        {selected && (
          <p className="files-status__text">
            <span className="files-status__name">
              {selected.kind === 'folder' ? `${selected.name}/` : selected.name}
            </span>{' '}
            {selected.kind === 'folder'
              ? `${selected.note}.`
              : `${selected.note}. Click or press Enter to open.`}
          </p>
        )}
        {selectedFile && (
          <p className="files-status__actions">
            <button type="button" className="btn" onClick={() => openFile(selectedFile)}>
              Open
            </button>
            {demo && (
              <button type="button" className="btn" onClick={() => os.openApp(demo)}>
                {DEMO_LABELS[demo]}
              </button>
            )}
          </p>
        )}
      </div>
    </section>
  );
}
