/*
 * The shell as a visitor meets it: windows, dock, desktop icons, launcher, keys, deep links
 * and the saved layout.
 * The registry is replaced by small test apps, so these tests do not depend on the real apps.
 *
 * Most tests run on a narrow desk (848 pixels wide), where nothing tiles and every window
 * fills the workspace. The tests of tiles, floating windows and the first screen use a
 * 1440x900 page: a 1440 by 788 workspace.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppDefinition, AppId, AppProps } from '../types';
import { sendShellCommand } from './commands';
import { MOVE_HINT, RESIZE_HINT, SHORTCUTS } from './keymap';
import { LAYOUT_KEY } from './layout';
import { FLOAT_TIP_KEY, Shell, THEME_KEY } from './Shell';

vi.mock('../registry', async () => {
  const { createElement } = await import('react');
  const rows: [AppId, string, string][] = [
    ['home', 'Summary', 'TS'],
    ['terminal', 'Console', 'CLI'],
    ['files', 'Files', 'CAB'],
    ['viewer', 'Reader', 'LST'],
    ['results', 'Competitions', 'TAPE'],
    ['experience', 'Experience', 'SEAT'],
    ['orderbook', 'Market maker', 'MM'],
    ['chess', 'Chess', 'CHESS'],
    ['orbit', 'Orbit', 'ORB'],
    ['contact', 'Contact', 'MAIL'],
  ];
  const registry: AppDefinition[] = rows.map(([id, title, mnemonic]) => {
    function TestApp({ windowId, args, os }: AppProps) {
      return createElement(
        'div',
        null,
        createElement('p', null, `${title} body ${args?.sym ?? args?.path ?? ''}`),
        createElement(
          'button',
          { type: 'button', onClick: () => os.announce(`Hello from ${title}.`) },
          `Announce from ${title}`,
        ),
        createElement(
          'button',
          { type: 'button', onClick: () => os.setTitle(windowId, `${title}: renamed`) },
          `Rename ${title}`,
        ),
      );
    }
    return {
      id,
      title,
      mnemonic,
      defaultSize: { width: 480, height: 360 },
      minSize: { width: 320, height: 240 },
      // Files stands in for an app whose chunk fails to load.
      load: () =>
        id === 'files'
          ? Promise.reject(new Error('The chunk did not load.'))
          : Promise.resolve({ default: TestApp }),
    };
  });
  return {
    registry,
    getApp: (id: AppId) => {
      const found = registry.find((app) => app.id === id);
      if (!found) {
        throw new Error(`No app "${id}".`);
      }
      return found;
    },
    findByMnemonic: (word: string) =>
      registry.find((app) => app.mnemonic === word.trim().toUpperCase()),
  };
});

function setHash(hash: string): void {
  // replaceState does not fire hashchange, so nothing leaks into the next test.
  window.history.replaceState(null, '', hash || window.location.pathname);
}

beforeEach(() => {
  vi.stubGlobal('innerWidth', 848);
  // boot.ts marks the page while the desk is the view on screen.
  document.documentElement.dataset.view = 'os';
});

afterEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  delete document.documentElement.dataset.view;
  setHash('');
  vi.unstubAllGlobals();
});

/** A 1440x900 page, so windows tile. */
function wide() {
  vi.stubGlobal('innerWidth', 1440);
  vi.stubGlobal('innerHeight', 900);
}

/** Left, top, width and height of a frame, in pixels. */
function place(frame: HTMLElement): number[] {
  return [frame.style.left, frame.style.top, frame.style.width, frame.style.height].map((value) =>
    Number.parseInt(value, 10),
  );
}

function toastTexts(): string[] {
  return [...document.querySelectorAll('.os-toast__text')].map((item) => item.textContent ?? '');
}

function setup(setView = vi.fn()) {
  const user = userEvent.setup();
  const view = render(<Shell setView={setView} />);
  return { user, setView, ...view };
}

function dialog(name: string): HTMLElement {
  return screen.getByRole('dialog', { name });
}

function chord(code: string, key: string, modifiers: { altKey?: boolean; ctrlKey?: boolean } = { altKey: true }) {
  fireEvent.keyDown(document.activeElement ?? document.body, { key, code, ...modifiers });
}

function press(key: string, shiftKey = false) {
  fireEvent.keyDown(document.activeElement ?? document.body, { key, code: key, shiftKey });
}

type User = ReturnType<typeof userEvent.setup>;

function dock(): HTMLElement {
  return screen.getByRole('toolbar', { name: 'Dock' });
}

async function openFromDock(user: User, name: RegExp) {
  await user.click(within(dock()).getByRole('button', { name }));
}

/** Open the Menu from its dock tile and give its input. */
async function commandLine(user: User): Promise<HTMLElement> {
  if (!screen.queryByRole('dialog', { name: 'Menu' })) {
    await user.click(within(dock()).getByRole('button', { name: 'Menu' }));
  }
  return screen.getByRole('textbox', { name: 'Type a word' });
}

/** Type a line into the Menu and press Enter. */
async function run(user: User, line: string) {
  await user.type(await commandLine(user), `${line}{Enter}`);
}

function liveRegion(): HTMLElement {
  const region = document.querySelector<HTMLElement>('.os-live');
  if (!region) {
    throw new Error('No live region.');
  }
  return region;
}

describe('at load', () => {
  it('shows the Summary at once, across a narrow desk, without taking focus', async () => {
    setup();
    const home = dialog('Summary');
    expect(home).toHaveAttribute('data-place', 'full');
    expect(place(home)).toEqual([10, 10, 828, 636]);
    expect(home).toHaveAttribute('data-focused', 'true');
    expect(home).not.toHaveClass('os-window--new');
    expect(await within(home).findByText(/Summary body/)).toBeInTheDocument();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(document.body).toHaveFocus();
    expect(window.location.hash).toBe('#/app/home');
  });

  it('puts the Summary alone in the middle of a wide desk', () => {
    wide();
    setup();
    expect(screen.getAllByRole('dialog').map((item) => item.id)).toEqual(['window-home']);
    const home = dialog('Summary');
    expect(home).toHaveAttribute('data-focused', 'true');
    expect(home).toHaveAttribute('data-place', 'alone');
    // Section 4, in workspace pixels.
    expect(place(home)).toEqual([220, 16, 1000, 756]);
    expect(document.body).toHaveFocus();
    expect(window.location.hash).toBe('#/app/home');
  });

  it('has no focused-window readout in the status bar', () => {
    setup();
    expect(within(screen.getByRole('banner')).queryByText('Summary')).not.toBeInTheDocument();
  });

  it('opens the app named in the address on top of the layout', async () => {
    setHash('#/app/orbit');
    setup();
    expect(dialog('Orbit')).toHaveAttribute('data-focused', 'true');
    expect(dialog('Summary')).toBeInTheDocument();
    expect(await screen.findByText(/Orbit body/)).toBeInTheDocument();
  });

  it('passes arguments from the address to the app', async () => {
    setHash('#/app/viewer?sym=FEMTO');
    setup();
    expect(await screen.findByText('Reader body FEMTO')).toBeInTheDocument();
  });

  it('puts focus on the top window when the visitor asked for the desk', () => {
    setHash('#/app/contact');
    render(<Shell setView={vi.fn()} takeFocus />);
    expect(dialog('Contact')).toHaveFocus();
  });
});

describe('window chrome', () => {
  it('labels each window and gives it the buttons for its place', async () => {
    wide();
    const { user } = setup();
    const home = within(dialog('Summary'));
    // Alone: Maximise and Close, and Move for the keyboard.
    for (const name of ['Move window', 'Maximise', 'Close']) {
      expect(home.getByRole('button', { name })).toBeInTheDocument();
    }
    for (const name of ['Float window', 'Tile window', 'Move to first place', 'Snap left', 'Snap right']) {
      expect(home.queryByRole('button', { name })).not.toBeInTheDocument();
    }
    // Move is for the keyboard: it takes no room until it has keyboard focus.
    expect(home.getByRole('button', { name: 'Move window' })).toHaveClass('os-window__move');
    // The other buttons carry an instant tooltip with their label and keys, and no native title.
    const tip = (scope: typeof home, name: string) => {
      const button = scope.getByRole('button', { name });
      expect(button).not.toHaveAttribute('title');
      return button.parentElement?.querySelector('.os-tip__text')?.textContent;
    };
    expect(tip(home, 'Maximise')).toBe('Maximise');
    expect(tip(home, 'Close')).toBe('Close (Alt+W)');
    expect(home.getByRole('button', { name: 'Resize window' })).toBeInTheDocument();
    expect(home.getByRole('heading', { name: 'Summary' })).toBeInTheDocument();
    expect(home.getByText('TS')).toBeInTheDocument();

    // A tile: Float window, Move to first place (not on the first tile), Maximise and Close.
    await openFromDock(user, /Contact/);
    const contact = within(dialog('Contact'));
    for (const name of ['Float window', 'Move to first place', 'Maximise', 'Close']) {
      expect(contact.getByRole('button', { name })).toBeInTheDocument();
    }
    expect(tip(contact, 'Float window')).toBe('Float window (Alt+T)');
    expect(within(dialog('Summary')).getByRole('button', { name: 'Float window' })).toBeInTheDocument();
    expect(within(dialog('Summary')).queryByRole('button', { name: 'Move to first place' })).not.toBeInTheDocument();

    // Floating: Tile window, Maximise and Close.
    await user.click(contact.getByRole('button', { name: 'Float window' }));
    expect(tip(contact, 'Tile window')).toBe('Tile window (Alt+T)');
    expect(contact.queryByRole('button', { name: 'Float window' })).not.toBeInTheDocument();
    expect(contact.queryByRole('button', { name: 'Move to first place' })).not.toBeInTheDocument();
  });

  it('gives a window on a narrow desk only Close, as it always fills the workspace', () => {
    setup();
    const home = within(dialog('Summary'));
    expect(home.getByRole('button', { name: 'Close' })).toBeInTheDocument();
    expect(home.queryByRole('button', { name: 'Maximise' })).not.toBeInTheDocument();
    expect(home.queryByRole('button', { name: 'Float window' })).not.toBeInTheDocument();
  });

  it('marks each window with its app, for the styles', () => {
    setup();
    expect(dialog('Summary')).toHaveAttribute('data-app', 'home');
  });

  it('opens an app from the dock, focuses it, and closes it again', async () => {
    const { user } = setup();
    await openFromDock(user, /Chess/);
    const chess = dialog('Chess');
    expect(chess).toHaveFocus();
    expect(chess).toHaveAttribute('data-focused', 'true');
    expect(dialog('Summary')).toHaveAttribute('data-focused', 'false');
    expect(window.location.hash).toBe('#/app/chess');

    await user.click(within(chess).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Chess' })).not.toBeInTheDocument();
    // Focus goes to the window that is now on top.
    expect(dialog('Summary')).toHaveFocus();
    expect(window.location.hash).toBe('#/app/home');
  });

  it('tiles a second window beside the first, and floats, tiles and maximises it from the buttons', async () => {
    wide();
    const { user } = setup();
    await openFromDock(user, /Contact/);
    const home = dialog('Summary');
    const contact = dialog('Contact');
    const buttons = within(contact);
    // Two equal columns, from x 118, with 10 pixel gaps.
    expect(place(home)).toEqual([118, 10, 651, 768]);
    expect(place(contact)).toEqual([779, 10, 651, 768]);
    expect(contact).toHaveAttribute('data-place', 'tile');

    await user.click(buttons.getByRole('button', { name: 'Float window' }));
    // It floats at its default size, centred, 16 down. The Summary is alone again.
    expect(contact).toHaveAttribute('data-place', 'floating');
    expect(place(contact)).toEqual([480, 16, 480, 360]);
    expect(place(home)).toEqual([220, 16, 1000, 756]);
    // Once a session, a toast says how to put it back.
    expect(toastTexts()).toEqual(['Contact floats. Tile window puts it back.']);
    expect(window.sessionStorage.getItem(FLOAT_TIP_KEY)).toBe('1');

    await user.click(buttons.getByRole('button', { name: 'Tile window' }));
    expect(place(contact)).toEqual([779, 10, 651, 768]);

    await user.click(buttons.getByRole('button', { name: 'Maximise' }));
    expect(contact).toHaveAttribute('data-max', 'true');
    expect(place(contact)).toEqual([10, 10, 1420, 768]);
    await user.click(buttons.getByRole('button', { name: 'Restore' }));
    expect(place(contact)).toEqual([779, 10, 651, 768]);

    // The second float says nothing more.
    await user.click(buttons.getByRole('button', { name: 'Float window' }));
    expect(toastTexts()).toHaveLength(1);
  });

  it('moves a tile to the first place from its button', async () => {
    wide();
    const { user } = setup();
    await openFromDock(user, /Contact/);
    await openFromDock(user, /Chess/);
    await user.click(within(dialog('Chess')).getByRole('button', { name: 'Move to first place' }));
    expect(place(dialog('Chess'))).toEqual([118, 10, 651, 768]);
    expect(place(dialog('Summary'))).toEqual([779, 10, 651, 379]);
    expect(within(dialog('Chess')).queryByRole('button', { name: 'Move to first place' })).not.toBeInTheDocument();
  });

  it('shares the last tile as tabs from the fifth window on', async () => {
    wide();
    const { user } = setup();
    for (const name of [/Contact/, /Chess/, /Orbit/, /Competitions/]) {
      await openFromDock(user, name);
    }
    const strip = screen.getByRole('group', { name: 'Windows in the last tile' });
    const tabs = within(strip).getAllByRole('button');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Orbit', 'Competitions']);
    expect(tabs[1]).toHaveAttribute('aria-pressed', 'true');
    // The hidden tab stays mounted, hidden and inert.
    const orbit = document.getElementById('window-orbit') as HTMLElement;
    expect(orbit).toHaveAttribute('hidden');
    expect(orbit).toHaveAttribute('inert');
    expect(await within(orbit).findByText(/Orbit body/)).toBeInTheDocument();
    await user.click(tabs[0] as HTMLElement);
    expect(dialog('Orbit')).toHaveAttribute('data-focused', 'true');
    expect(document.getElementById('window-results')).toHaveAttribute('hidden');
    expect(place(dialog('Orbit'))).toEqual([779, 399 + 28, 651, 379 - 28]);
  });

  it('raises a window when it is clicked and keeps the address in step', async () => {
    const { user } = setup();
    await openFromDock(user, /Contact/);
    await user.click(within(dialog('Summary')).getByText(/Summary body/));
    expect(dialog('Summary')).toHaveAttribute('data-focused', 'true');
    expect(window.location.hash).toBe('#/app/home');
  });

  it('lifts a tile out after a 12 pixel drag, then moves and resizes it as a floating window', async () => {
    wide();
    const { user } = setup();
    await openFromDock(user, /Contact/);
    const contact = dialog('Contact');
    const title = within(contact).getByRole('heading', { name: 'Contact' });
    fireEvent.pointerDown(title, { button: 0, clientX: 300, clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(title, { clientX: 295, clientY: 104, pointerId: 1 });
    // Under 12 pixels it stays a tile.
    expect(contact).toHaveAttribute('data-place', 'tile');
    fireEvent.pointerMove(title, { clientX: 100, clientY: 130, pointerId: 1 });
    // It floats under the pointer at its tile size. The Summary closes up.
    expect(contact).toHaveAttribute('data-place', 'floating');
    expect(place(contact)).toEqual([579, 10, 651, 768]);
    expect(place(dialog('Summary'))).toEqual([220, 16, 1000, 756]);
    fireEvent.pointerMove(title, { clientX: 50, clientY: 130, pointerId: 1 });
    fireEvent.pointerUp(title, { pointerId: 1 });
    expect(place(contact)).toEqual([529, 10, 651, 768]);

    const grip = within(contact).getByRole('button', { name: 'Resize window' });
    fireEvent.pointerDown(grip, { button: 0, clientX: 500, clientY: 400, pointerId: 1 });
    fireEvent.pointerMove(grip, { clientX: 460, clientY: 380, pointerId: 1 });
    fireEvent.pointerUp(grip, { pointerId: 1 });
    fireEvent.click(grip, { detail: 1 });
    expect(place(contact)).toEqual([529, 10, 611, 748]);
    // The click that ends a drag does not start resize mode.
    expect(screen.queryByText(RESIZE_HINT)).not.toBeInTheDocument();
  });

  it('maximises and restores on a double-click on the title bar', async () => {
    wide();
    const { user } = setup();
    const home = dialog('Summary');
    await user.dblClick(within(home).getByRole('heading', { name: 'Summary' }));
    expect(home).toHaveAttribute('data-max', 'true');
    await user.dblClick(within(home).getByRole('heading', { name: 'Summary' }));
    expect(place(home)).toEqual([220, 16, 1000, 756]);
  });

  it('starts resize mode from the keyboard after a drag that ended without a click', async () => {
    const { user } = setup();
    await openFromDock(user, /Contact/);
    const contact = dialog('Contact');
    const grip = within(contact).getByRole('button', { name: 'Resize window' });

    // A cancelled drag: no click follows it.
    fireEvent.pointerDown(grip, { button: 0, clientX: 500, clientY: 400, pointerId: 1 });
    fireEvent.pointerMove(grip, { clientX: 540, clientY: 420, pointerId: 1 });
    fireEvent.pointerCancel(grip, { pointerId: 1 });
    // A key press on a button arrives as a click with detail 0.
    fireEvent.click(grip, { detail: 0 });
    expect(within(contact).getByText(RESIZE_HINT)).toBeInTheDocument();
    fireEvent.click(grip, { detail: 0 });
    expect(screen.queryByText(RESIZE_HINT, { selector: 'p' })).not.toBeInTheDocument();

    // A drag whose pointer was let go away from the grip: again no click.
    fireEvent.pointerDown(grip, { button: 0, clientX: 540, clientY: 420, pointerId: 1 });
    fireEvent.pointerMove(grip, { clientX: 560, clientY: 440, pointerId: 1 });
    fireEvent.pointerUp(grip, { pointerId: 1 });
    fireEvent.click(grip, { detail: 0 });
    expect(within(contact).getByText(RESIZE_HINT)).toBeInTheDocument();
  });

  it('keeps a broken app inside its own window', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { user } = setup();
    await openFromDock(user, /Files/);
    const alert = await within(dialog('Files')).findByRole('alert');
    expect(alert).toHaveTextContent('This app failed to load.');
    expect(within(dialog('Summary')).getByText(/Summary body/)).toBeInTheDocument();
    await user.click(within(dialog('Files')).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Files' })).not.toBeInTheDocument();
  });
});

describe('dock', () => {
  it('is one Tab from the top: "Skip to dock" is the first Tab stop', async () => {
    const { user } = setup();
    document.body.focus();
    await user.tab();
    const skip = screen.getByRole('button', { name: 'Skip to dock' });
    expect(skip).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(within(dock()).getByRole('button', { name: 'Menu' })).toHaveFocus();
  });

  it('has the Menu tile and one labelled tile for each app but the Reader, in groups', () => {
    setup();
    const tiles = within(dock()).getAllByRole('button');
    expect(tiles.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Menu',
      'Summary, running',
      'Competitions',
      'Experience',
      'Contact',
      'Market maker',
      'Chess',
      'Orbit',
      'Console',
      'Files',
    ]);
    // Every tile shows its name. Each accessible name starts with that name.
    expect(tiles.map((button) => button.querySelector('.os-dock__label')?.textContent)).toEqual([
      'Menu',
      'Summary',
      'Competitions',
      'Experience',
      'Contact',
      'Market maker',
      'Chess',
      'Orbit',
      'Console',
      'Files',
    ]);
    expect(tiles[0]).toHaveAttribute('aria-keyshortcuts', 'Control+K');
    expect(dock().querySelectorAll('.os-dock__rule')).toHaveLength(3);
    expect(dock().querySelector('.os-dock__tip')).toBeNull();
    expect(dock()).toHaveAttribute('aria-orientation', 'horizontal');
  });

  it('opens every app from its tile', async () => {
    const { user } = setup();
    const titles = ['Summary', 'Competitions', 'Experience', 'Contact', 'Market maker', 'Chess', 'Orbit', 'Console', 'Files'];
    for (const title of titles) {
      await user.click(within(dock()).getByRole('button', { name: new RegExp(`^${title}(, running)?$`) }));
      expect(dialog(title)).toHaveFocus();
      expect(within(dock()).getByRole('button', { name: `${title}, running` })).toHaveAttribute(
        'data-focused',
        'true',
      );
    }
    expect(screen.getAllByRole('dialog')).toHaveLength(titles.length);
  });

  it('shows a running mark that follows the focused window', async () => {
    const { user } = setup();
    const home = within(dock()).getByRole('button', { name: /^Summary/ });
    expect(home).toHaveAttribute('data-running', 'true');
    expect(home).toHaveAttribute('data-focused', 'true');
    await openFromDock(user, /Chess/);
    expect(home).toHaveAttribute('data-focused', 'false');
    const chess = within(dock()).getByRole('button', { name: 'Chess, running' });
    expect(chess).toHaveAttribute('data-focused', 'true');
    await user.click(within(dialog('Chess')).getByRole('button', { name: 'Close' }));
    expect(within(dock()).getByRole('button', { name: 'Chess' })).toHaveAttribute(
      'data-running',
      'false',
    );
  });

  it('is one Tab stop, and the arrow keys, Home and End move inside it', async () => {
    const { user } = setup();
    const tiles = within(dock()).getAllByRole('button');
    expect(tiles.filter((tile) => tile.tabIndex === 0)).toEqual([tiles[0]]);
    act(() => tiles[0]?.focus());
    await user.keyboard('{ArrowRight}');
    expect(tiles[1]).toHaveFocus();
    expect(tiles.filter((tile) => tile.tabIndex === 0)).toEqual([tiles[1]]);
    await user.keyboard('{End}');
    expect(tiles[tiles.length - 1]).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(tiles[0]).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(tiles[tiles.length - 1]).toHaveFocus();
    await user.keyboard('{Home}');
    expect(tiles[0]).toHaveFocus();
    // Enter on a tile opens its app.
    await user.keyboard('{ArrowRight}{ArrowRight}{Enter}');
    expect(dialog('Competitions')).toHaveFocus();
  });

  it('brings a closed window back where it was, to the pixel', async () => {
    wide();
    const { user } = setup();
    await openFromDock(user, /Contact/);
    await openFromDock(user, /Chess/);
    await openFromDock(user, /Orbit/);
    const before = place(dialog('Contact'));
    expect(before).toEqual([779, 10, 651, 379]);
    await user.click(within(dialog('Contact')).getByRole('button', { name: 'Close' }));
    // The others close up.
    expect(place(dialog('Chess'))).toEqual([779, 10, 651, 379]);
    await openFromDock(user, /Contact/);
    expect(place(dialog('Contact'))).toEqual(before);
  });
});

describe('desktop icons', () => {
  function icons(): HTMLElement {
    return screen.getByRole('list', { name: 'Desktop icons' });
  }

  it('lists seven shortcuts with the plain names', () => {
    setup();
    expect(
      within(icons())
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual([
      'Summary, shortcut',
      'Competitions, shortcut',
      'Experience, shortcut',
      'Education, shortcut',
      'Skills, shortcut',
      'Contact, shortcut',
      'About this site, shortcut',
    ]);
  });

  it('opens education and skills in one click', async () => {
    const { user } = setup();
    await user.click(within(icons()).getByRole('button', { name: /^Education/ }));
    expect(await screen.findByText('Reader body record/education.txt')).toBeInTheDocument();
    expect(window.location.hash).toBe('#/app/viewer?path=record%2Feducation.txt');
    await user.click(within(icons()).getByRole('button', { name: /^Skills/ }));
    expect(await screen.findByText('Reader body record/skills.txt')).toBeInTheDocument();
  });

  it('opens the window each label names, and About this site in the Reader', async () => {
    const { user } = setup();
    await user.click(within(icons()).getByRole('button', { name: /^Competitions/ }));
    expect(dialog('Competitions')).toHaveFocus();
    expect(window.location.hash).toBe('#/app/results');
    await user.click(within(icons()).getByRole('button', { name: /^Experience/ }));
    expect(dialog('Experience')).toHaveFocus();
    await user.click(within(icons()).getByRole('button', { name: /^About this site/ }));
    expect(await screen.findByText('Reader body about-this-site.txt')).toBeInTheDocument();
    expect(window.location.hash).toBe('#/app/viewer?path=about-this-site.txt');
  });

  it('is one Tab stop, and Up and Down move inside it', async () => {
    const { user } = setup();
    const buttons = within(icons()).getAllByRole('button');
    expect(buttons.filter((button) => button.tabIndex === 0)).toEqual([buttons[0]]);
    act(() => buttons[0]?.focus());
    await user.keyboard('{ArrowDown}');
    expect(buttons[1]).toHaveFocus();
    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(buttons[buttons.length - 1]).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(await screen.findByText('Reader body about-this-site.txt')).toBeInTheDocument();
  });

  it('comes before the windows and the dock in the Tab order', () => {
    setup();
    const order = [screen.getByRole('banner'), icons(), dialog('Summary'), dock()];
    for (let index = 1; index < order.length; index += 1) {
      const before = order[index - 1] as HTMLElement;
      const after = order[index] as HTMLElement;
      expect(before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });
});

describe('Menu', () => {
  it('is closed at load and opens from the dock as a dialog that is not modal', async () => {
    const { user } = setup();
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument();
    const tile = within(dock()).getByRole('button', { name: 'Menu' });
    expect(tile).toHaveAttribute('aria-expanded', 'false');
    const input = await commandLine(user);
    expect(input).toHaveFocus();
    expect(tile).toHaveAttribute('aria-expanded', 'true');
    expect(dialog('Menu')).not.toHaveAttribute('aria-modal');
    // Tab is free to leave it.
    await user.tab();
    expect(input).not.toHaveFocus();
    await user.click(within(dialog('Menu')).getByRole('button', { name: 'Close menu' }));
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument();
    expect(tile).toHaveFocus();
  });

  it('lists the dock apps, the sections inside windows and the desk actions, so nothing needs typing', async () => {
    const { user } = setup();
    await commandLine(user);
    const menu = dialog('Menu');
    expect(within(menu).getByText('Ctrl+K')).toBeInTheDocument();
    const list = within(menu).getByRole('navigation', { name: 'Sections' });
    const names = within(list)
      .getAllByRole('button')
      .map((button) => button.textContent);
    expect(names).toEqual([
      'Summary TS',
      'Competitions TAPE',
      'Experience SEAT',
      'Contact MAIL',
      'Market maker MM',
      'Chess CHESS',
      'Orbit ORB',
      'Console CLI',
      'Files CAB',
      'Projects BOOK',
      'Education',
      'Skills',
      'About this site',
      'Plain view',
      'Reset desk',
      'Theme: Dark',
      'Theme: Light',
      'Theme: Ledger',
      'Theme: High contrast',
      'Help',
    ]);
    await user.click(within(list).getByRole('button', { name: /Orbit/ }));
    expect(dialog('Orbit')).toHaveFocus();
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument();
  });

  it('keeps only the entries that start with the typed text, and runs the first on Enter', async () => {
    const { user } = setup();
    const input = await commandLine(user);
    expect(input).toHaveAttribute('placeholder', 'Type a word, then Enter. Example: experience');
    await user.type(input, 'exp');
    const list = within(dialog('Menu')).getByRole('navigation', { name: 'Sections' });
    expect(within(list).getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Experience SEAT',
    ]);
    // The row Enter runs is the current row.
    expect(within(list).getByRole('button', { name: /Experience/ })).toHaveAttribute('data-current', 'true');
    await user.keyboard('{Enter}');
    expect(dialog('Experience')).toHaveFocus();
  });

  it('says Enter runs a known word that has no entry, and never says "Nothing starts with that"', async () => {
    const { user } = setup();
    const input = await commandLine(user);
    const menu = within(dialog('Menu'));
    await user.type(input, 'copy');
    expect(menu.getByText('Press Enter to run "copy".')).toBeInTheDocument();
    await user.clear(input);
    await user.type(input, 'zzz');
    expect(menu.getByText('Nothing starts with that. Press Enter to try the word.')).toBeInTheDocument();
  });

  it('opens Competitions for results, a word that is not on its tile', async () => {
    const { user } = setup();
    await run(user, 'results');
    expect(dialog('Competitions')).toHaveFocus();
  });

  it('opens an app when its mnemonic is typed and Enter is pressed, then closes', async () => {
    const { user } = setup();
    await run(user, 'mm go');
    expect(dialog('Market maker')).toHaveFocus();
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument();
    expect(liveRegion()).toHaveTextContent('Opened Market maker.');
  });

  it('runs the line from the GO button too', async () => {
    const { user } = setup();
    await user.type(await commandLine(user), 'tape');
    await user.click(within(dialog('Menu')).getByRole('button', { name: 'GO' }));
    expect(dialog('Competitions')).toBeInTheDocument();
  });

  it('opens the Reader for a project code, with the code in the address', async () => {
    const { user } = setup();
    await run(user, 'mmsim');
    expect(await screen.findByText('Reader body MMSIM')).toBeInTheDocument();
    expect(window.location.hash).toBe('#/app/viewer?sym=MMSIM');
  });

  it('starts the Reader afresh when the code changes', async () => {
    const { user } = setup();
    await run(user, 'quote orbit');
    expect(await screen.findByText('Reader body ORBIT')).toBeInTheDocument();
    await run(user, 'quote femto');
    expect(await screen.findByText('Reader body FEMTO')).toBeInTheDocument();
    expect(screen.getAllByRole('dialog', { name: 'Reader' })).toHaveLength(1);
  });

  it('answers text it does not know, and stays open', async () => {
    const { user } = setup();
    await run(user, 'zzzz');
    const reply = 'No command "zzzz". Type help for the list.';
    expect(screen.getByText(reply, { selector: '.os-cmd__reply' })).toBeInTheDocument();
    expect(liveRegion()).toHaveTextContent(reply);
    expect(screen.getByRole('textbox', { name: 'Type a word' })).toHaveValue('');
    expect(dialog('Menu')).toBeInTheDocument();
  });

  it('gives a typed word to the app that owns it, and a project code to the Reader', async () => {
    const { user } = setup();
    // CHESS is an app name and a project code. Typed, the app wins.
    await run(user, 'chess go');
    expect(dialog('Chess')).toHaveFocus();
    expect(screen.queryByRole('dialog', { name: 'Reader' })).not.toBeInTheDocument();
    await run(user, 'femto');
    expect(await screen.findByText('Reader body FEMTO')).toBeInTheDocument();
    await run(user, 'open orb');
    expect(dialog('Orbit')).toHaveFocus();
  });

  it('resets the desk: one window, the Summary at its start, and says so', async () => {
    const { user } = setup();
    await openFromDock(user, /Chess/);
    await openFromDock(user, /Contact/);
    await openFromDock(user, /Orbit/);
    await run(user, 'reset');
    expect(screen.getAllByRole('dialog').map((item) => item.id)).toEqual(['window-home']);
    expect(dialog('Summary')).toHaveFocus();
    expect(liveRegion()).toHaveTextContent('Desk reset. The Summary is open.');
    // One toast says the same, with a Dismiss button.
    expect(toastTexts()).toEqual(['Desk reset. The Summary is open.']);
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(toastTexts()).toEqual([]);
  });

  it('lets toasts leave after 5 seconds, and keeps three at most', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<Shell setView={vi.fn()} />);
    for (const word of ['ledger', 'dark', 'light', 'contrast']) {
      await run(user, word);
    }
    expect(toastTexts()).toEqual(['Theme: Dark.', 'Theme: Light.', 'Theme: High contrast.']);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(toastTexts()).toEqual([]);
    vi.useRealTimers();
  });

  it('tiles every window again, and gives focus back to the top one', async () => {
    wide();
    const { user } = setup();
    await openFromDock(user, /Contact/);
    await run(user, 'float');
    expect(dialog('Contact')).toHaveAttribute('data-place', 'floating');
    await run(user, 'tile');
    expect(liveRegion()).toHaveTextContent('Tiled 2 windows.');
    expect(place(dialog('Summary'))).toEqual([118, 10, 651, 768]);
    expect(place(dialog('Contact'))).toEqual([779, 10, 651, 768]);
    expect(dialog('Contact')).toHaveFocus();
  });

  it('follows a link to another app while the desk is open', async () => {
    setup();
    setHash('#/app/contact');
    fireEvent(window, new HashChangeEvent('hashchange'));
    expect(await screen.findByRole('dialog', { name: 'Contact' })).toHaveAttribute(
      'data-focused',
      'true',
    );
  });
});

describe('plain view', () => {
  it('asks for the plain view from the status bar and from the Menu', async () => {
    const { user, setView } = setup();
    await user.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Plain view' }));
    expect(setView).toHaveBeenCalledWith('plain');
    await commandLine(user);
    await user.click(within(dialog('Menu')).getByRole('button', { name: /Plain view/ }));
    expect(setView).toHaveBeenCalledTimes(2);
    await run(user, 'plain');
    expect(setView).toHaveBeenCalledTimes(3);
  });
});

describe('keyboard map', () => {
  it('switches window with Alt+. and Alt+, and moves focus with it', async () => {
    const { user } = setup();
    await openFromDock(user, /Chess/);
    await openFromDock(user, /Contact/);
    chord('Period', '.');
    expect(await screen.findByRole('dialog', { name: 'Summary' })).toHaveFocus();
    chord('Period', '.');
    expect(dialog('Chess')).toHaveFocus();
    chord('Comma', ',');
    expect(dialog('Summary')).toHaveFocus();
    expect(window.location.hash).toBe('#/app/home');
  });

  it('closes the focused window with Alt+W', async () => {
    const { user } = setup();
    await openFromDock(user, /Chess/);
    chord('KeyW', 'w');
    expect(screen.queryByRole('dialog', { name: 'Chess' })).not.toBeInTheDocument();
    expect(dialog('Summary')).toHaveFocus();
    chord('KeyW', 'w');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      screen.getByText('No open windows. Open a section from the dock below, or reset the desk.'),
    ).toBeInTheDocument();
    // With no window left, focus lands on the dock.
    expect(within(dock()).getByRole('button', { name: 'Menu' })).toHaveFocus();
    // The empty desk has its own Reset desk button.
    await user.click(within(screen.getByRole('main')).getByRole('button', { name: 'Reset desk' }));
    expect(dialog('Summary')).toHaveFocus();
  });

  it('opens the Menu with Ctrl+K, and Esc closes it and goes back to the window', async () => {
    const { user } = setup();
    await openFromDock(user, /Chess/);
    chord('KeyK', 'k', { ctrlKey: true });
    const input = await screen.findByRole('textbox', { name: 'Type a word' });
    expect(input).toHaveFocus();
    // Pressed again, the chord goes back to the command line.
    await user.tab();
    chord('KeyK', 'k', { ctrlKey: true });
    expect(input).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument();
    expect(dialog('Chess')).toHaveFocus();
  });

  it('swaps tiles with Alt+M and the arrows, and moves a floating window by a step', async () => {
    wide();
    const { user } = setup();
    await openFromDock(user, /Contact/);
    const contact = dialog('Contact');
    chord('KeyM', 'm');
    const move = within(contact).getByRole('button', { name: 'Move window' });
    expect(move).toHaveFocus();
    expect(move).toHaveAttribute('aria-pressed', 'true');
    expect(within(contact).getByText(MOVE_HINT)).toBeInTheDocument();
    expect(liveRegion()).toHaveTextContent(MOVE_HINT);
    // A tile swaps with its neighbour.
    press('ArrowLeft');
    expect(place(contact)).toEqual([118, 10, 651, 768]);
    expect(place(dialog('Summary'))).toEqual([779, 10, 651, 768]);
    press('Enter');
    expect(screen.queryByText(MOVE_HINT, { selector: 'p' })).not.toBeInTheDocument();
    expect(liveRegion()).toHaveTextContent('Window placed.');

    // Alt+T floats it. Then the arrows move it by 16 pixels.
    chord('KeyT', 't');
    expect(contact).toHaveAttribute('data-place', 'floating');
    expect(place(contact)).toEqual([480, 16, 480, 360]);
    chord('KeyM', 'm');
    press('ArrowRight');
    press('ArrowRight');
    press('ArrowDown');
    expect(place(contact)).toEqual([512, 32, 480, 360]);
    press('Enter');
    // Out of the mode, arrows are left alone.
    press('ArrowRight');
    expect(place(contact)).toEqual([512, 32, 480, 360]);
    // Alt+T tiles it again.
    chord('KeyT', 't');
    expect(contact).toHaveAttribute('data-place', 'tile');
  });

  it('places a window in move mode with Shift and an arrow, and Esc puts it back', async () => {
    wide();
    const { user } = setup();
    await openFromDock(user, /Contact/);
    await openFromDock(user, /Chess/);
    const contact = dialog('Contact');
    expect(place(contact)).toEqual([779, 10, 651, 379]);
    await user.click(within(contact).getByRole('button', { name: 'Move window' }));
    press('ArrowLeft', true);
    expect(place(contact)).toEqual([118, 10, 651, 768]);
    press('ArrowUp', true);
    expect(contact).toHaveAttribute('data-max', 'true');
    press('ArrowDown', true);
    expect(contact).toHaveAttribute('data-max', 'false');
    press('ArrowRight', true);
    expect(place(contact)).toEqual([779, 399, 651, 379]);
    press('Escape');
    expect(place(contact)).toEqual([779, 10, 651, 379]);
    expect(liveRegion()).toHaveTextContent('Move cancelled.');
    expect(within(contact).getByRole('button', { name: 'Move window' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('puts back only the place on Esc: a title set during the mode stays', async () => {
    wide();
    const { user } = setup();
    await openFromDock(user, /Contact/);
    const contact = dialog('Contact');
    const rename = await within(contact).findByRole('button', { name: 'Rename Contact' });
    chord('KeyT', 't');
    chord('KeyM', 'm');
    press('ArrowRight');
    expect(place(contact)[0]).toBe(496);
    // The app renames its window while it is being moved. No focus change, so the mode goes on.
    fireEvent.click(rename);
    expect(dialog('Contact: renamed')).toBe(contact);
    press('Escape');
    expect(place(contact)[0]).toBe(480);
    expect(dialog('Contact: renamed')).toBe(contact);
  });

  it('takes the chords from a text field, and leaves plain typing alone', async () => {
    const { user } = setup();
    await openFromDock(user, /Chess/);
    const input = await commandLine(user);
    await user.click(input);
    await user.keyboard('wm.,');
    expect(input).toHaveValue('wm.,');
    expect(dialog('Chess')).toBeInTheDocument();

    // AltGr (Ctrl and Alt) is not a chord.
    fireEvent.keyDown(input, { key: 'w', code: 'KeyW', altKey: true, ctrlKey: true });
    expect(dialog('Chess')).toBeInTheDocument();

    // Alt+W closes the top window, though focus is in the field. The event stops there.
    const seen = vi.fn();
    input.addEventListener('keydown', seen);
    const passed = fireEvent.keyDown(input, { key: 'w', code: 'KeyW', altKey: true });
    input.removeEventListener('keydown', seen);
    expect(passed).toBe(false);
    expect(seen).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: 'Chess' })).not.toBeInTheDocument();
    expect(input).toHaveValue('wm.,');
    expect(input).toHaveFocus();
  });

  it('resizes a window with Alt+R and the arrows: a tile floats first, and Esc tiles it again', async () => {
    wide();
    const { user } = setup();
    await openFromDock(user, /Contact/);
    const contact = dialog('Contact');
    chord('KeyR', 'r');
    expect(within(contact).getByRole('button', { name: 'Resize window' })).toHaveFocus();
    expect(within(contact).getByText(RESIZE_HINT)).toBeInTheDocument();
    press('ArrowLeft');
    press('ArrowUp');
    expect(contact).toHaveAttribute('data-place', 'floating');
    expect(place(contact)).toEqual([779, 10, 635, 752]);
    press('Escape');
    expect(contact).toHaveAttribute('data-place', 'tile');
    expect(place(contact)).toEqual([779, 10, 651, 768]);
  });

  it('never traps Tab: in move mode Tab ends the mode and moves on', async () => {
    wide();
    const { user } = setup();
    await openFromDock(user, /Contact/);
    const contact = dialog('Contact');
    chord('KeyM', 'm');
    await user.tab();
    expect(within(contact).getByRole('button', { name: 'Float window' })).toHaveFocus();
    expect(screen.queryByText(MOVE_HINT, { selector: 'p' })).not.toBeInTheDocument();
    // Tab keeps going out of the window and reaches the rest of the desk.
    for (let count = 0; count < 12 && contact.contains(document.activeElement); count += 1) {
      await user.tab();
    }
    expect(contact.contains(document.activeElement)).toBe(false);
    expect(document.body).not.toHaveFocus();
  });
});

describe('Help', () => {
  it('opens from the status bar, starts in plain words, lists the chords, and closes with Esc', async () => {
    const { user } = setup();
    const button = screen.getByRole('button', { name: 'Help' });
    await user.click(button);
    const help = dialog('Help');
    expect(help).toHaveFocus();
    expect(within(help).getAllByRole('heading').map((item) => item.textContent)).toEqual([
      'Help',
      'How this desk works',
      'Words on this desk',
      'Keyboard',
    ]);
    // The glossary explains every tag and the short words on the desk.
    const tags = within(help).getByText('Tags').closest('div');
    expect(tags).toHaveTextContent('TS Summary');
    expect(tags).toHaveTextContent('TAPE Competitions');
    expect(tags).toHaveTextContent('BOOK Projects');
    expect(within(help).getByText('GO')).toBeInTheDocument();
    expect(within(help).getByText(/MAX DD is maximum drawdown/)).toBeInTheDocument();
    expect(
      within(help).getByText('Arrow keys move inside the dock and the desktop icons. Each is one Tab stop.'),
    ).toBeInTheDocument();
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(help).toHaveTextContent(
      'Two to four windows share the screen in even tiles. Drag a title bar to lift a window out; Tile window puts it back. The buttons on the right also fill the screen or close the window.',
    );
    for (const action of ['Next window', 'Close window', 'Float or tile window', 'Move window', 'Resize window', 'Toggle plain view']) {
      expect(within(help).getByRole('rowheader', { name: action })).toBeInTheDocument();
    }
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Help' })).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('names only buttons that are on the desk', async () => {
    wide();
    const { user } = setup();
    // Contact is a tile that is not first. Chess floats, so it has Tile window.
    await openFromDock(user, /Contact/);
    await openFromDock(user, /Chess/);
    await user.click(within(dialog('Chess')).getByRole('button', { name: 'Float window' }));
    for (const shortcut of SHORTCUTS) {
      for (const name of shortcut.buttons) {
        const found = screen.queryAllByRole('button', { name });
        expect(found.length, `${shortcut.action}: ${name}`).toBeGreaterThan(0);
      }
    }
    await user.click(screen.getByRole('button', { name: 'Help' }));
    const help = within(dialog('Help'));
    expect(help.getByRole('columnheader', { name: 'Button' })).toBeInTheDocument();
    const next = help.getByRole('rowheader', { name: 'Next window' }).closest('tr');
    expect(next).toHaveTextContent('No button. The dock focuses any app. Or type NEXT.');
    const placeRow = help.getByRole('rowheader', { name: 'Place window' }).closest('tr');
    expect(placeRow).toHaveTextContent('Move to first place, Maximise. The same button again restores.');
    const float = help.getByRole('rowheader', { name: 'Float or tile window' }).closest('tr');
    expect(float).toHaveTextContent('Float window, Tile window');
    expect(within(float as HTMLElement).getByText('T')).toHaveClass('kbd');
  });

  it('opens with "?", but not while typing in a field', async () => {
    const { user } = setup();
    const input = await commandLine(user);
    await user.type(input, '?');
    expect(input).toHaveValue('?');
    expect(screen.queryByRole('dialog', { name: 'Help' })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.keyboard('?');
    expect(dialog('Help')).toHaveFocus();
  });

  it('opens from the Menu and closes from its button', async () => {
    const { user } = setup();
    await run(user, 'help');
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument();
    const help = dialog('Help');
    expect(help).toHaveFocus();
    await user.click(within(help).getByRole('button', { name: 'Close help' }));
    expect(screen.queryByRole('dialog', { name: 'Help' })).not.toBeInTheDocument();
  });
});

describe('theme', () => {
  it('picks one of four themes from the Theme panel, at once, and remembers it', async () => {
    const { user, unmount } = setup();
    const shell = document.querySelector('.os-shell');
    expect(shell).toHaveAttribute('data-theme', 'desk');
    const button = within(screen.getByRole('banner')).getByRole('button', { name: 'Theme' });
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    const panel = dialog('Theme');
    expect(panel).not.toHaveAttribute('aria-modal');
    const group = within(panel).getByRole('group', { name: 'Theme' });
    const radios = within(group).getAllByRole('radio');
    expect(radios.map((radio) => radio.closest('label')?.querySelector('.os-theme__label')?.textContent)).toEqual([
      'Dark',
      'Light',
      'Ledger',
      'High contrast',
    ]);
    expect(within(group).getByRole('radio', { name: /^Dark/ })).toBeChecked();
    expect(within(group).getByRole('radio', { name: /^Dark/ })).toHaveFocus();
    expect(within(panel).getByText('Navy ink on green ledger paper.')).toBeInTheDocument();
    // Each row of swatches reads its own theme's tokens.
    expect(panel.querySelectorAll('.os-theme__swatches[data-theme="ledger"] .os-theme__swatch')).toHaveLength(4);

    await user.click(within(group).getByRole('radio', { name: /^Ledger/ }));
    expect(shell).toHaveAttribute('data-theme', 'ledger');
    expect(window.localStorage.getItem(THEME_KEY)).toBe('ledger');
    expect(toastTexts()).toEqual(['Theme: Ledger.']);
    expect(liveRegion()).toHaveTextContent('Theme: Ledger.');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Theme' })).not.toBeInTheDocument();
    expect(button).toHaveFocus();

    unmount();
    render(<Shell setView={vi.fn()} />);
    expect(document.querySelector('.os-shell')).toHaveAttribute('data-theme', 'ledger');
  });

  it('falls back to Dark for a stored theme it does not know', () => {
    window.localStorage.setItem(THEME_KEY, 'neon');
    setup();
    expect(document.querySelector('.os-shell')).toHaveAttribute('data-theme', 'desk');
  });

  it('picks a theme from the Menu, and opens the panel for the word theme', async () => {
    const { user } = setup();
    await commandLine(user);
    await user.click(within(dialog('Menu')).getByRole('button', { name: 'Theme: High contrast' }));
    expect(document.querySelector('.os-shell')).toHaveAttribute('data-theme', 'contrast');
    await run(user, 'theme');
    expect(dialog('Theme')).toBeInTheDocument();
    await user.click(within(dialog('Theme')).getByRole('button', { name: 'Close theme' }));
    expect(screen.queryByRole('dialog', { name: 'Theme' })).not.toBeInTheDocument();
  });
});

describe('saved layout', () => {
  it('saves nothing until the visitor changes the layout', () => {
    setup();
    expect(window.sessionStorage.getItem(LAYOUT_KEY)).toBeNull();
    expect(window.localStorage.getItem(LAYOUT_KEY)).toBeNull();
  });

  it('restores windows, places and focus on a reload in the same tab', async () => {
    wide();
    const first = setup();
    await openFromDock(first.user, /Chess/);
    await openFromDock(first.user, /Contact/);
    await first.user.click(within(dialog('Contact')).getByRole('button', { name: 'Float window' }));
    await first.user.click(within(dialog('Summary')).getByRole('button', { name: 'Close' }));
    expect(window.sessionStorage.getItem(LAYOUT_KEY)).toContain('"chess"');
    expect(window.localStorage.getItem(LAYOUT_KEY)).toBeNull();
    first.unmount();
    setHash('');

    setup();
    expect(screen.getAllByRole('dialog').map((item) => item.id)).toEqual([
      'window-chess',
      'window-contact',
    ]);
    expect(dialog('Contact')).toHaveAttribute('data-place', 'floating');
    expect(place(dialog('Contact'))).toEqual([480, 16, 480, 360]);
    expect(dialog('Contact')).toHaveAttribute('data-focused', 'true');
    expect(dialog('Chess')).toHaveAttribute('data-place', 'alone');
    expect(place(dialog('Chess'))).toEqual([480, 16, 480, 360]);
  });

  it('starts a new visit on the first screen: a layout in localStorage is not read', () => {
    const rect = { x: 8, y: 8, width: 480, height: 360 };
    window.localStorage.setItem(
      LAYOUT_KEY,
      JSON.stringify({ v: 4, windows: [{ appId: 'chess', mode: 'floating', max: false, float: rect, z: 1 }] }),
    );
    setup();
    expect(screen.getAllByRole('dialog').map((item) => item.id)).toEqual(['window-home']);
  });

  it('drops a layout saved before the tiling desk, so a returning visitor gets the new one', () => {
    const rect = { x: 8, y: 8, width: 480, height: 360 };
    window.sessionStorage.setItem(
      LAYOUT_KEY,
      JSON.stringify({ v: 3, windows: [{ appId: 'chess', rect, snap: 'none', z: 1 }] }),
    );
    setup();
    expect(screen.getAllByRole('dialog').map((item) => item.id)).toEqual(['window-home']);
  });

  it('falls back to the default layout when the saved text is broken', () => {
    window.sessionStorage.setItem(LAYOUT_KEY, '{"v":3,"windows":"no"}');
    setup();
    expect(dialog('Summary')).toBeInTheDocument();
  });

  it('clears the saved layout on Reset desk from the top bar', async () => {
    const { user } = setup();
    await openFromDock(user, /Chess/);
    expect(window.sessionStorage.getItem(LAYOUT_KEY)).not.toBeNull();
    await user.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Reset desk' }));
    expect(window.sessionStorage.getItem(LAYOUT_KEY)).toBeNull();
    expect(screen.getAllByRole('dialog').map((item) => item.id)).toEqual(['window-home']);
  });
});

describe('history', () => {
  it('adds a history entry for a window the visitor opens, and Back brings the last one forward', async () => {
    const { user } = setup();
    const before = window.history.length;
    await openFromDock(user, /Chess/);
    expect(window.location.hash).toBe('#/app/chess');
    expect(window.history.length).toBe(before + 1);
    // Back: the address goes back to the Summary, and the shell follows it.
    setHash('#/app/home');
    fireEvent(window, new HashChangeEvent('hashchange'));
    expect(dialog('Summary')).toHaveAttribute('data-focused', 'true');
    // A focus change or a close replaces the entry instead of adding one.
    const after = window.history.length;
    chord('Period', '.');
    expect(window.history.length).toBe(after);
  });

  it('leaves the address and the keys alone while the plain view shows', async () => {
    const { user } = setup();
    document.documentElement.dataset.view = 'plain';
    await openFromDock(user, /Chess/);
    expect(window.location.hash).toBe('#/app/home');
    chord('KeyW', 'w');
    expect(dialog('Chess')).toBeInTheDocument();
  });

  it('opens Contact from the top bar', async () => {
    const { user } = setup();
    await user.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Contact' }));
    expect(dialog('Contact')).toHaveFocus();
  });
});

describe('the API given to apps', () => {
  it('announces through one polite live region', async () => {
    const { user } = setup();
    const region = liveRegion();
    expect(region).toHaveAttribute('aria-live', 'polite');
    await user.click(await screen.findByRole('button', { name: 'Announce from Summary' }));
    expect(region).toHaveTextContent('Hello from Summary.');
  });

  it('lets an app rename its window', async () => {
    const { user } = setup();
    await user.click(await screen.findByRole('button', { name: 'Rename Summary' }));
    expect(dialog('Summary: renamed')).toBeInTheDocument();
  });

  it('takes window commands from an app through sendShellCommand', async () => {
    const { user } = setup();
    await openFromDock(user, /Console/);
    await openFromDock(user, /Competitions/);
    await user.click(await screen.findByRole('button', { name: 'Announce from Console' }));
    expect(dialog('Console')).toHaveAttribute('data-focused', 'true');

    let reply: string | null = null;
    act(() => {
      reply = sendShellCommand('snap left', 'terminal');
    });
    expect(reply).toBe('Moved Competitions to the first place.');
    expect(screen.getAllByRole('dialog')[0]).toBe(dialog('Competitions'));
  });
});
