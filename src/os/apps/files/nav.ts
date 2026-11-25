/*
 * Keyboard logic for the Cabinet tree. Pure functions, so they are easy to test.
 *
 *   Up, Down     move through the visible rows
 *   Home, End    first and last visible row
 *   Right        open a closed folder, or step into an open one
 *   Left         close an open folder, or step out to the parent folder
 *   Enter        open a file, or toggle a folder
 *   a letter     jump to the next visible name that starts with it
 */
import type { DeskFile, DeskNode } from '../../shared/deskTree';

export interface TreeState {
  /** Paths of the open folders. */
  expanded: ReadonlySet<string>;
  /** Path of the selected row. */
  selected: string;
}

export interface TreeRow {
  node: DeskNode;
  level: 1 | 2;
  /** Path of the parent folder, for rows at level 2. */
  parent?: string;
  /** Position among its siblings, from 1. */
  position: number;
  /** Number of siblings, itself included. */
  setSize: number;
}

export interface KeyResult {
  state: TreeState;
  /** False when the key means nothing here. The caller then leaves the event alone. */
  handled: boolean;
  /** Set when the key asks to open a file. */
  open?: DeskFile;
}

/** The rows on screen, top to bottom. Children show only under an open folder. */
export function visibleRows(tree: readonly DeskNode[], expanded: ReadonlySet<string>): TreeRow[] {
  const rows: TreeRow[] = [];
  tree.forEach((node, index) => {
    rows.push({ node, level: 1, position: index + 1, setSize: tree.length });
    if (node.kind === 'folder' && expanded.has(node.path)) {
      node.children.forEach((child, childIndex) => {
        rows.push({
          node: child,
          level: 2,
          parent: node.path,
          position: childIndex + 1,
          setSize: node.children.length,
        });
      });
    }
  });
  return rows;
}

export function toggleFolder(state: TreeState, path: string): TreeState {
  const expanded = new Set(state.expanded);
  if (!expanded.delete(path)) {
    expanded.add(path);
  }
  return { expanded, selected: state.selected };
}

export function pressKey(tree: readonly DeskNode[], state: TreeState, key: string): KeyResult {
  const rows = visibleRows(tree, state.expanded);
  const index = rows.findIndex((row) => row.node.path === state.selected);
  const current = rows[index];
  const select = (row: TreeRow | undefined): KeyResult => ({
    state: row ? { ...state, selected: row.node.path } : state,
    handled: true,
  });

  if (!current) {
    // The selection is gone, for example inside a folder that was closed. Start again at the top.
    return rows[0] ? select(rows[0]) : { state, handled: false };
  }

  switch (key) {
    case 'ArrowDown':
      return select(rows[index + 1]);
    case 'ArrowUp':
      return select(rows[index - 1]);
    case 'Home':
      return select(rows[0]);
    case 'End':
      return select(rows[rows.length - 1]);
    case 'ArrowRight':
      if (current.node.kind !== 'folder') {
        return { state, handled: true };
      }
      if (!state.expanded.has(current.node.path)) {
        return { state: toggleFolder(state, current.node.path), handled: true };
      }
      return select(rows[index + 1]?.level === 2 ? rows[index + 1] : undefined);
    case 'ArrowLeft':
      if (current.node.kind === 'folder') {
        return state.expanded.has(current.node.path)
          ? { state: toggleFolder(state, current.node.path), handled: true }
          : { state, handled: true };
      }
      return current.parent
        ? { state: { ...state, selected: current.parent }, handled: true }
        : { state, handled: true };
    case 'Enter':
      if (current.node.kind === 'folder') {
        return { state: toggleFolder(state, current.node.path), handled: true };
      }
      return { state, handled: true, open: current.node };
    default:
      break;
  }

  if (/^[a-z0-9]$/i.test(key)) {
    const letter = key.toLowerCase();
    // Search from the row after the current one, and wrap round.
    for (let step = 1; step <= rows.length; step += 1) {
      const row = rows[(index + step) % rows.length];
      if (row && row.node.name.toLowerCase().startsWith(letter)) {
        return select(row);
      }
    }
    return { state, handled: true };
  }

  return { state, handled: false };
}
