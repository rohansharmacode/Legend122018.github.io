import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { getApp } from '../../registry';
import { renderApp } from '../../testing';
import FilesApp, { initialTree } from './index';
import { deskTree } from '../../shared/deskTree';

function selectedName(): string | null {
  const item = screen.getByRole('treeitem', { selected: true });
  return item.querySelector('.files-row__name')?.textContent ?? null;
}

describe('Files', () => {
  it('renders a tree with the first folder open and selected', () => {
    renderApp(FilesApp);
    expect(screen.getByRole('heading', { name: getApp('files').title })).toBeInTheDocument();
    const tree = screen.getByRole('tree');
    const book = within(tree).getByRole('treeitem', { name: /^book\// });
    expect(book).toHaveAttribute('aria-expanded', 'true');
    expect(book).toHaveAttribute('aria-selected', 'true');
    expect(book).toHaveAttribute('tabindex', '0');
    expect(within(book).getByRole('group')).toBeInTheDocument();
    expect(within(tree).getByRole('treeitem', { name: /^tape\// })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    // Only the selected row is in the Tab order.
    expect(tree.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
  });

  it('moves with the arrow keys and opens a file in the Reader with Enter', () => {
    const { os } = renderApp(FilesApp);
    const tree = screen.getByRole('tree');
    screen.getByRole('treeitem', { selected: true }).focus();

    fireEvent.keyDown(document.activeElement ?? tree, { key: 'ArrowDown' });
    expect(selectedName()).toBe('orbit.inst');
    expect(screen.getByRole('treeitem', { selected: true })).toHaveFocus();

    fireEvent.keyDown(document.activeElement ?? tree, { key: 'ArrowDown' });
    expect(selectedName()).toBe('mmsim.inst');

    fireEvent.keyDown(document.activeElement ?? tree, { key: 'Enter' });
    expect(os.openApp).toHaveBeenCalledWith('viewer', { path: 'book/mmsim.inst' });
  });

  it('closes and opens a folder with Left and Right', () => {
    renderApp(FilesApp);
    const book = screen.getByRole('treeitem', { name: /^book\// });
    book.focus();
    expect(screen.getByRole('treeitem', { name: /^orbit\.inst, / })).toBeInTheDocument();
    fireEvent.keyDown(book, { key: 'ArrowLeft' });
    expect(book).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('treeitem', { name: /^orbit\.inst, / })).toBeNull();
    fireEvent.keyDown(book, { key: 'ArrowRight' });
    expect(book).toHaveAttribute('aria-expanded', 'true');
  });

  it('names every row by its name and its note, files as well as folders', () => {
    renderApp(FilesApp);
    const book = deskTree.find((node) => node.kind === 'folder' && node.name === 'book');
    const orbit = book?.kind === 'folder' ? book.children[0] : undefined;
    const wire = deskTree.find((node) => node.name === 'contact.txt');
    expect(orbit?.note).toBeTruthy();
    expect(wire?.note).toBeTruthy();
    expect(
      screen.getByRole('treeitem', { name: `${orbit?.name}, ${orbit?.note}` }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('treeitem', { name: `${wire?.name}, ${wire?.note}` }),
    ).toBeInTheDocument();
    expect(screen.getByRole('treeitem', { name: `book/, ${book?.note}` })).toBeInTheDocument();
  });

  it('jumps to a name when a letter is typed', () => {
    renderApp(FilesApp);
    const book = screen.getByRole('treeitem', { name: /^book\// });
    book.focus();
    fireEvent.keyDown(book, { key: 'a' });
    expect(selectedName()).toBe('about-this-site.txt');
  });

  it('does not take Tab or shell chords', () => {
    const { os } = renderApp(FilesApp);
    const book = screen.getByRole('treeitem', { name: /^book\// });
    book.focus();
    expect(fireEvent.keyDown(book, { key: 'Tab' })).toBe(true);
    expect(fireEvent.keyDown(book, { key: 'w', altKey: true })).toBe(true);
    expect(selectedName()).toBe('book/');
    expect(os.openApp).not.toHaveBeenCalled();
  });

  it('opens a file in the Reader on one click, and opens or closes a folder on one click', () => {
    const { os } = renderApp(FilesApp);
    fireEvent.click(screen.getByText('contact.txt'));
    expect(os.openApp).toHaveBeenCalledTimes(1);
    expect(os.openApp).toHaveBeenLastCalledWith('viewer', { path: 'contact.txt' });
    const book = screen.getByRole('treeitem', { name: /^book\// });
    fireEvent.click(within(book).getByText('book/'));
    expect(book).toHaveAttribute('aria-expanded', 'false');
    expect(os.openApp).toHaveBeenCalledTimes(1);
  });

  it('shows the note of each file after its name', () => {
    renderApp(FilesApp);
    const row = screen.getByText('melr.inst').closest('.files-row') as HTMLElement;
    expect(row).toHaveTextContent('melr.instMelrose Industries equity research');
  });

  it('offers the demo app for a project that has one', () => {
    const { os } = renderApp(FilesApp);
    fireEvent.click(screen.getByText('chess.inst'));
    expect(selectedName()).toBe('chess.inst');
    expect(screen.getByText(/Click or press Enter to open\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Chess demo' }));
    expect(os.openApp).toHaveBeenLastCalledWith('chess');
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(os.openApp).toHaveBeenLastCalledWith('viewer', { path: 'book/chess.inst' });
  });

  it('offers no demo for a file without one, and no actions for a folder', () => {
    renderApp(FilesApp);
    expect(screen.queryByRole('button', { name: 'Open' })).toBeNull();
    fireEvent.click(screen.getByText('bcode.inst'));
    expect(screen.getByRole('button', { name: 'Open' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /demo|sketch/ })).toBeNull();
  });
});

describe('Files opened at a path', () => {
  it('opens at a folder from a desktop icon: expanded and selected', () => {
    renderApp(FilesApp, { args: { path: 'tape' } });
    const tree = screen.getByRole('tree');
    const tape = within(tree).getByRole('treeitem', { name: /^tape\// });
    expect(tape).toHaveAttribute('aria-expanded', 'true');
    expect(tape).toHaveAttribute('aria-selected', 'true');
    expect(within(tree).getByRole('treeitem', { name: /^book\// })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(tree.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
  });

  it('opens the folder that holds a file and selects the file', () => {
    const state = initialTree('book/mmsim.inst');
    expect([...state.expanded]).toEqual(['book']);
    expect(state.selected).toBe('book/mmsim.inst');
    expect(initialTree('desk:/Contact.txt')).toEqual({ expanded: new Set(), selected: 'contact.txt' });
  });

  it('falls back to the usual start for an unknown path', () => {
    expect(initialTree('nowhere')).toEqual(initialTree(undefined));
    expect(initialTree(undefined).selected).toBe(deskTree[0]?.path);
  });
});
