/*
 * The shell as a visitor meets it: windows, launcher, keys, deep links, saved layout.
 * The registry is replaced by small test apps, so these tests do not depend on the real apps.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppDefinition, AppId, AppProps } from '../types';
import { sendShellCommand } from './commands';
import { MOVE_HINT, RESIZE_HINT, SHORTCUTS } from './keymap';
import { LAYOUT_KEY } from './layout';
import { Shell, THEME_KEY } from './Shell';

vi.mock('../registry', async () => {
  const { createElement } = await import('react');
  const rows: [AppId, string, string][] = [
    ['home', 'Tear Sheet', 'TS'],
    ['terminal', 'Console', 'CLI'],
    ['files', 'Cabinet', 'CAB'],
    ['viewer', 'Listing', 'LST'],
    ['results', 'Tape', 'TAPE'],
    ['orderbook', 'Market Maker', 'MM'],
    ['chess', 'Chess', 'CHESS'],
    ['orbit', 'Orbit', 'ORB'],
    ['contact', 'Contact', 'MAIL'],
  ];
  const registry: AppDefinition[] = rows.map(([id, title, mnemonic]) => {
    function TestApp({ windowId, args, os }: AppProps) {
      return createElement(
        'div',
        null,
        createElement('p', null, `${title} body ${args?.sym ?? ''}`),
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
      // The Cabinet stands in for an app whose chunk fails to load.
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

afterEach(() => {
  window.localStorage.clear();
  setHash('');
  vi.unstubAllGlobals();
});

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

function keyBar(): HTMLElement {
  return screen.getByRole('navigation', { name: 'Apps' });
}

async function openFromKeyBar(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  await user.click(within(keyBar()).getByRole('button', { name }));
}

function liveRegion(): HTMLElement {
  const region = document.querySelector<HTMLElement>('.os-live');
  if (!region) {
    throw new Error('No live region.');
  }
  return region;
}

describe('at load', () => {
  it('shows the Tear Sheet at once, maximised on a narrow desk, without taking focus', async () => {
    setup();
    const home = dialog('Tear Sheet');
    expect(home).toHaveAttribute('data-snap', 'max');
    expect(home).toHaveAttribute('data-focused', 'true');
    expect(home).not.toHaveClass('os-window--new');
    expect(await within(home).findByText(/Tear Sheet body/)).toBeInTheDocument();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(document.body).toHaveFocus();
    expect(window.location.hash).toBe('#/app/home');
  });

  it('tiles the Tear Sheet, the Tape and the Market Maker on a wide desk', () => {
    vi.stubGlobal('innerWidth', 1440);
    vi.stubGlobal('innerHeight', 900);
    setup();
    expect(screen.getAllByRole('dialog').map((item) => item.id)).toEqual([
      'window-home',
      'window-results',
      'window-orderbook',
    ]);
    expect(dialog('Tear Sheet')).toHaveAttribute('data-focused', 'true');
    expect(dialog('Tape')).toHaveAttribute('data-focused', 'false');
  });

  it('opens the app named in the address on top of the layout', async () => {
    setHash('#/app/orbit');
    setup();
    expect(dialog('Orbit')).toHaveAttribute('data-focused', 'true');
    expect(dialog('Tear Sheet')).toBeInTheDocument();
    expect(await screen.findByText(/Orbit body/)).toBeInTheDocument();
  });

  it('passes arguments from the address to the app', async () => {
    setHash('#/app/viewer?sym=FEMTO');
    setup();
    expect(await screen.findByText('Listing body FEMTO')).toBeInTheDocument();
  });

  it('puts focus on the top window when the visitor asked for the desk', () => {
    setHash('#/app/contact');
    render(<Shell setView={vi.fn()} takeFocus />);
    expect(dialog('Contact')).toHaveFocus();
  });
});

describe('window chrome', () => {
  it('labels each window and gives it the five action buttons', () => {
    setup();
    const home = within(dialog('Tear Sheet'));
    for (const name of ['Move window', 'Snap left', 'Snap right', 'Restore', 'Close']) {
      expect(home.getByRole('button', { name })).toBeInTheDocument();
    }
    expect(home.getByRole('button', { name: 'Resize window' })).toBeInTheDocument();
    expect(home.getByRole('heading', { name: 'Tear Sheet' })).toBeInTheDocument();
    expect(home.getByText('TS')).toBeInTheDocument();
  });

  it('opens an app from the key bar, focuses it, and closes it again', async () => {
    const { user } = setup();
    await openFromKeyBar(user, /Chess/);
    const chess = dialog('Chess');
    expect(chess).toHaveFocus();
    expect(chess).toHaveAttribute('data-focused', 'true');
    expect(dialog('Tear Sheet')).toHaveAttribute('data-focused', 'false');
    expect(window.location.hash).toBe('#/app/chess');

    await user.click(within(chess).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Chess' })).not.toBeInTheDocument();
    // Focus goes to the window that is now on top.
    expect(dialog('Tear Sheet')).toHaveFocus();
    expect(window.location.hash).toBe('#/app/home');
  });

  it('snaps, maximises and restores from the buttons', async () => {
    const { user } = setup();
    await openFromKeyBar(user, /Contact/);
    const contact = dialog('Contact');
    const buttons = within(contact);
    expect(contact.style.width).toBe('480px');

    await user.click(buttons.getByRole('button', { name: 'Snap left' }));
    expect(contact).toHaveAttribute('data-snap', 'left');
    expect(contact.style.left).toBe('8px');
    expect(contact.style.width).toBe('412px');

    await user.click(buttons.getByRole('button', { name: 'Snap right' }));
    expect(contact.style.left).toBe('428px');

    await user.click(buttons.getByRole('button', { name: 'Maximise' }));
    expect(contact.style.width).toBe('832px');
    await user.click(buttons.getByRole('button', { name: 'Restore' }));
    expect(contact).toHaveAttribute('data-snap', 'none');
    expect(contact.style.width).toBe('480px');
  });

  it('restores a snapped window when its snap button is pressed again', async () => {
    const { user } = setup();
    await openFromKeyBar(user, /Contact/);
    const contact = dialog('Contact');
    const left = within(contact).getByRole('button', { name: 'Snap left' });
    const right = within(contact).getByRole('button', { name: 'Snap right' });
    expect(left).toHaveAttribute('aria-pressed', 'false');

    await user.click(left);
    expect(left).toHaveAttribute('aria-pressed', 'true');
    await user.click(right);
    expect(left).toHaveAttribute('aria-pressed', 'false');
    expect(right).toHaveAttribute('aria-pressed', 'true');
    await user.click(right);
    expect(contact).toHaveAttribute('data-snap', 'none');
    expect(right).toHaveAttribute('aria-pressed', 'false');
    expect(contact.style.width).toBe('480px');
  });

  it('raises a window when it is clicked and keeps the address in step', async () => {
    const { user } = setup();
    await openFromKeyBar(user, /Contact/);
    await user.click(within(dialog('Tear Sheet')).getByText(/Tear Sheet body/));
    expect(dialog('Tear Sheet')).toHaveAttribute('data-focused', 'true');
    expect(window.location.hash).toBe('#/app/home');
  });

  it('drags by the title bar and resizes by the corner', async () => {
    const { user } = setup();
    await openFromKeyBar(user, /Contact/);
    const contact = dialog('Contact');
    const title = within(contact).getByRole('heading', { name: 'Contact' });
    fireEvent.pointerDown(title, { button: 0, clientX: 100, clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(title, { clientX: 150, clientY: 130, pointerId: 1 });
    fireEvent.pointerUp(title, { pointerId: 1 });
    expect(contact.style.left).toBe('86px');
    expect(contact.style.top).toBe('66px');

    const grip = within(contact).getByRole('button', { name: 'Resize window' });
    fireEvent.pointerDown(grip, { button: 0, clientX: 500, clientY: 400, pointerId: 1 });
    fireEvent.pointerMove(grip, { clientX: 540, clientY: 420, pointerId: 1 });
    fireEvent.pointerUp(grip, { pointerId: 1 });
    fireEvent.click(grip, { detail: 1 });
    expect(contact.style.width).toBe('520px');
    expect(contact.style.height).toBe('380px');
    // The click that ends a drag does not start resize mode.
    expect(screen.queryByText(RESIZE_HINT)).not.toBeInTheDocument();
  });

  it('starts resize mode from the keyboard after a drag that ended without a click', async () => {
    const { user } = setup();
    await openFromKeyBar(user, /Contact/);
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
    await openFromKeyBar(user, /Cabinet/);
    const alert = await within(dialog('Cabinet')).findByRole('alert');
    expect(alert).toHaveTextContent('This app failed to load.');
    expect(within(dialog('Tear Sheet')).getByText(/Tear Sheet body/)).toBeInTheDocument();
    await user.click(within(dialog('Cabinet')).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Cabinet' })).not.toBeInTheDocument();
  });
});

describe('launcher', () => {
  it('lists every app on the key bar, so nothing needs typing', () => {
    setup();
    const names = within(keyBar())
      .getAllByRole('button')
      .map((button) => button.textContent);
    expect(names).toEqual([
      'TS Tear Sheet',
      'CLI Console',
      'CAB Cabinet',
      'LST Listing',
      'TAPE Tape',
      'MM Market Maker',
      'CHESS Chess',
      'ORB Orbit',
      'MAIL Contact',
      'PLAIN Plain view',
    ]);
  });

  it('opens an app when its mnemonic is typed and Enter is pressed', async () => {
    const { user } = setup();
    const input = screen.getByRole('textbox', { name: 'Command line' });
    await user.type(input, 'mm go{Enter}');
    expect(dialog('Market Maker')).toHaveFocus();
    expect(input).toHaveValue('');
    expect(screen.getByText('Opened Market Maker.', { selector: '.os-cmd__reply' })).toBeInTheDocument();
    expect(liveRegion()).toHaveTextContent('Opened Market Maker.');
  });

  it('runs the line from the GO button too', async () => {
    const { user } = setup();
    await user.type(screen.getByRole('textbox', { name: 'Command line' }), 'tape');
    await user.click(screen.getByRole('button', { name: 'GO' }));
    expect(dialog('Tape')).toBeInTheDocument();
  });

  it('opens a listing for a symbol, with the symbol in the address', async () => {
    const { user } = setup();
    await user.type(screen.getByRole('textbox', { name: 'Command line' }), 'mmsim{Enter}');
    expect(await screen.findByText('Listing body MMSIM')).toBeInTheDocument();
    expect(window.location.hash).toBe('#/app/viewer?sym=MMSIM');
  });

  it('starts the listing app afresh when the symbol changes', async () => {
    const { user } = setup();
    const input = screen.getByRole('textbox', { name: 'Command line' });
    await user.type(input, 'lst orbit{Enter}');
    expect(await screen.findByText('Listing body ORBIT')).toBeInTheDocument();
    await user.type(input, 'lst femto{Enter}');
    expect(await screen.findByText('Listing body FEMTO')).toBeInTheDocument();
    expect(screen.getAllByRole('dialog', { name: 'Listing' })).toHaveLength(1);
  });

  it('starts the line for the listing key, which needs a symbol', async () => {
    const { user } = setup();
    await openFromKeyBar(user, /Listing/);
    const input = screen.getByRole('textbox', { name: 'Command line' });
    expect(input).toHaveValue('LST ');
    expect(input).toHaveFocus();
    expect(screen.getByText('LST needs a symbol. Example: LST MMSIM GO.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Listing' })).not.toBeInTheDocument();
  });

  it('answers text it does not know', async () => {
    const { user } = setup();
    await user.type(screen.getByRole('textbox', { name: 'Command line' }), 'xyz{Enter}');
    const reply = '"xyz" is not a listed symbol or command. Type help.';
    expect(screen.getByText(reply, { selector: '.os-cmd__reply' })).toBeInTheDocument();
    expect(liveRegion()).toHaveTextContent(reply);
  });

  it('opens a listing from the watchlist', async () => {
    const { user } = setup();
    const rail = screen.getByRole('complementary', { name: 'Watchlist' });
    expect(within(rail).getAllByRole('row')).toHaveLength(16);
    await user.click(within(rail).getByRole('button', { name: /^TIPS/ }));
    expect(await screen.findByText('Listing body TIPS')).toBeInTheDocument();
    expect(dialog('Listing')).toHaveFocus();
  });

  it('gives a typed word to the app that owns it, and a watchlist row to the listing', async () => {
    const { user } = setup();
    const input = screen.getByRole('textbox', { name: 'Command line' });
    // CHESS is a mnemonic and a symbol. Typed, the app wins.
    await user.type(input, 'chess go{Enter}');
    expect(dialog('Chess')).toHaveFocus();
    expect(screen.queryByRole('dialog', { name: 'Listing' })).not.toBeInTheDocument();
    // The same word on the watchlist always opens the listing.
    const rail = screen.getByRole('complementary', { name: 'Watchlist' });
    await user.click(within(rail).getByRole('button', { name: /^CHESS/ }));
    expect(await screen.findByText('Listing body CHESS')).toBeInTheDocument();
    // ORBIT is a symbol only (the app is ORB), so typing it opens the listing.
    await user.type(input, 'orbit{Enter}');
    expect(await screen.findByText('Listing body ORBIT')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Orbit' })).not.toBeInTheDocument();
    await user.type(input, 'orb{Enter}');
    expect(dialog('Orbit')).toHaveFocus();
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
  it('asks for the plain view from the status bar and from the command line', async () => {
    const { user, setView } = setup();
    await user.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Plain view' }));
    expect(setView).toHaveBeenCalledWith('plain');
    await openFromKeyBar(user, /Plain view/);
    expect(setView).toHaveBeenCalledTimes(2);
    await user.type(screen.getByRole('textbox', { name: 'Command line' }), 'plain{Enter}');
    expect(setView).toHaveBeenCalledTimes(3);
  });
});

describe('keyboard map', () => {
  it('switches window with Alt+. and Alt+, and moves focus with it', async () => {
    const { user } = setup();
    await openFromKeyBar(user, /Chess/);
    await openFromKeyBar(user, /Contact/);
    chord('Period', '.');
    expect(await screen.findByRole('dialog', { name: 'Tear Sheet' })).toHaveFocus();
    chord('Period', '.');
    expect(dialog('Chess')).toHaveFocus();
    chord('Comma', ',');
    expect(dialog('Tear Sheet')).toHaveFocus();
    expect(window.location.hash).toBe('#/app/home');
  });

  it('closes the focused window with Alt+W', async () => {
    const { user } = setup();
    await openFromKeyBar(user, /Chess/);
    chord('KeyW', 'w');
    expect(screen.queryByRole('dialog', { name: 'Chess' })).not.toBeInTheDocument();
    expect(dialog('Tear Sheet')).toHaveFocus();
    chord('KeyW', 'w');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText(/No open windows/)).toBeInTheDocument();
    // With no window left, focus lands on the command line.
    expect(screen.getByRole('textbox', { name: 'Command line' })).toHaveFocus();
  });

  it('focuses the command line with Ctrl+K, and Esc goes back to the window', async () => {
    const { user } = setup();
    await openFromKeyBar(user, /Chess/);
    chord('KeyK', 'k', { ctrlKey: true });
    const input = screen.getByRole('textbox', { name: 'Command line' });
    expect(input).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(dialog('Chess')).toHaveFocus();
  });

  it('moves a window with Alt+M and the arrows, and Enter keeps the new place', async () => {
    const { user } = setup();
    await openFromKeyBar(user, /Contact/);
    const contact = dialog('Contact');
    expect(contact.style.left).toBe('36px');
    chord('KeyM', 'm');
    const move = within(contact).getByRole('button', { name: 'Move window' });
    expect(move).toHaveFocus();
    expect(move).toHaveAttribute('aria-pressed', 'true');
    expect(within(contact).getByText(MOVE_HINT)).toBeInTheDocument();
    expect(liveRegion()).toHaveTextContent(MOVE_HINT);

    press('ArrowRight');
    press('ArrowRight');
    press('ArrowDown');
    expect(contact.style.left).toBe('68px');
    expect(contact.style.top).toBe('52px');
    press('Enter');
    expect(screen.queryByText(MOVE_HINT, { selector: 'p' })).not.toBeInTheDocument();
    expect(contact.style.left).toBe('68px');
    // Out of the mode, arrows are left alone.
    press('ArrowRight');
    expect(contact.style.left).toBe('68px');
  });

  it('snaps in move mode with Shift and an arrow, and Esc puts the window back', async () => {
    const { user } = setup();
    await openFromKeyBar(user, /Contact/);
    const contact = dialog('Contact');
    await user.click(within(contact).getByRole('button', { name: 'Move window' }));
    press('ArrowLeft', true);
    expect(contact).toHaveAttribute('data-snap', 'left');
    press('ArrowUp', true);
    expect(contact).toHaveAttribute('data-snap', 'max');
    press('ArrowDown', true);
    expect(contact).toHaveAttribute('data-snap', 'none');
    press('ArrowRight', true);
    expect(contact).toHaveAttribute('data-snap', 'right');
    press('Escape');
    expect(contact).toHaveAttribute('data-snap', 'none');
    expect(contact.style.left).toBe('36px');
    expect(within(contact).getByRole('button', { name: 'Move window' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('puts back only the place on Esc: a title set during the mode stays', async () => {
    const { user } = setup();
    await openFromKeyBar(user, /Contact/);
    const contact = dialog('Contact');
    const rename = await within(contact).findByRole('button', { name: 'Rename Contact' });
    chord('KeyM', 'm');
    press('ArrowRight');
    expect(contact.style.left).toBe('52px');
    // The app renames its window while it is being moved. No focus change, so the mode goes on.
    fireEvent.click(rename);
    expect(dialog('Contact: renamed')).toBe(contact);
    press('Escape');
    expect(contact.style.left).toBe('36px');
    expect(dialog('Contact: renamed')).toBe(contact);
  });

  it('takes the chords from a text field, and leaves plain typing alone', async () => {
    const { user } = setup();
    await openFromKeyBar(user, /Chess/);
    const input = screen.getByRole('textbox', { name: 'Command line' });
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

  it('resizes a window with Alt+R and the arrows', async () => {
    const { user } = setup();
    await openFromKeyBar(user, /Contact/);
    const contact = dialog('Contact');
    chord('KeyR', 'r');
    expect(within(contact).getByRole('button', { name: 'Resize window' })).toHaveFocus();
    expect(within(contact).getByText(RESIZE_HINT)).toBeInTheDocument();
    press('ArrowRight');
    press('ArrowUp');
    expect(contact.style.width).toBe('496px');
    expect(contact.style.height).toBe('344px');
    press('Escape');
    expect(contact.style.width).toBe('480px');
    expect(contact.style.height).toBe('360px');
  });

  it('never traps Tab: in move mode Tab ends the mode and moves on', async () => {
    const { user } = setup();
    await openFromKeyBar(user, /Contact/);
    const contact = dialog('Contact');
    chord('KeyM', 'm');
    await user.tab();
    expect(within(contact).getByRole('button', { name: 'Snap left' })).toHaveFocus();
    expect(screen.queryByText(MOVE_HINT, { selector: 'p' })).not.toBeInTheDocument();
    // Tab keeps going out of the window and reaches the rest of the desk.
    for (let count = 0; count < 12 && contact.contains(document.activeElement); count += 1) {
      await user.tab();
    }
    expect(contact.contains(document.activeElement)).toBe(false);
    expect(document.body).not.toHaveFocus();
  });
});

describe('shortcut list', () => {
  it('opens from the status bar, lists the chords, and closes with Esc', async () => {
    const { user } = setup();
    const button = screen.getByRole('button', { name: 'Shortcuts' });
    await user.click(button);
    const help = dialog('Keyboard shortcuts');
    expect(help).toHaveFocus();
    expect(button).toHaveAttribute('aria-expanded', 'true');
    for (const action of ['Next window', 'Close window', 'Move window', 'Resize window', 'Toggle plain view']) {
      expect(within(help).getByRole('rowheader', { name: action })).toBeInTheDocument();
    }
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('names only buttons that are on the desk', async () => {
    const { user } = setup();
    // The Contact window opens free, so its square button reads "Maximise".
    await openFromKeyBar(user, /Contact/);
    for (const shortcut of SHORTCUTS) {
      for (const name of shortcut.buttons) {
        const found = screen.queryAllByRole('button', { name });
        expect(found.length, `${shortcut.action}: ${name}`).toBeGreaterThan(0);
      }
    }
    await user.click(screen.getByRole('button', { name: 'Shortcuts' }));
    const help = within(dialog('Keyboard shortcuts'));
    expect(help.getByRole('columnheader', { name: 'Button' })).toBeInTheDocument();
    const next = help.getByRole('rowheader', { name: 'Next window' }).closest('tr');
    expect(next).toHaveTextContent('No button. The key bar focuses any app. Or type NEXT.');
    const snap = help.getByRole('rowheader', { name: 'Snap window' }).closest('tr');
    expect(snap).toHaveTextContent('Snap left, Snap right, Maximise. The same button again restores.');
  });

  it('opens from the command line and closes from its button', async () => {
    const { user } = setup();
    await user.type(screen.getByRole('textbox', { name: 'Command line' }), 'help{Enter}');
    const help = dialog('Keyboard shortcuts');
    await user.click(within(help).getByRole('button', { name: 'Close shortcuts' }));
    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).not.toBeInTheDocument();
  });
});

describe('theme', () => {
  it('switches between desk and paper and remembers the choice', async () => {
    const { user, unmount } = setup();
    const shell = document.querySelector('.os-shell');
    expect(shell).toHaveAttribute('data-theme', 'desk');
    await user.click(screen.getByRole('button', { name: 'Paper' }));
    expect(shell).toHaveAttribute('data-theme', 'paper');
    expect(screen.getByRole('button', { name: 'Paper' })).toHaveAttribute('aria-pressed', 'true');
    expect(window.localStorage.getItem(THEME_KEY)).toBe('paper');
    unmount();
    render(<Shell setView={vi.fn()} />);
    expect(document.querySelector('.os-shell')).toHaveAttribute('data-theme', 'paper');
  });
});

describe('saved layout', () => {
  it('saves nothing until the visitor changes the layout', () => {
    setup();
    expect(window.localStorage.getItem(LAYOUT_KEY)).toBeNull();
  });

  it('restores windows, places and focus on the next load', async () => {
    const first = setup();
    await openFromKeyBar(first.user, /Chess/);
    await openFromKeyBar(first.user, /Contact/);
    await first.user.click(within(dialog('Contact')).getByRole('button', { name: 'Snap right' }));
    await first.user.click(within(dialog('Tear Sheet')).getByRole('button', { name: 'Close' }));
    expect(window.localStorage.getItem(LAYOUT_KEY)).toContain('"chess"');
    first.unmount();
    setHash('');

    setup();
    expect(screen.getAllByRole('dialog').map((item) => item.id)).toEqual([
      'window-chess',
      'window-contact',
    ]);
    expect(dialog('Contact')).toHaveAttribute('data-snap', 'right');
    expect(dialog('Contact')).toHaveAttribute('data-focused', 'true');
    expect(dialog('Chess').style.left).toBe('36px');
  });

  it('falls back to the default layout when the saved text is broken', () => {
    window.localStorage.setItem(LAYOUT_KEY, '{"v":1,"windows":"no"}');
    setup();
    expect(dialog('Tear Sheet')).toBeInTheDocument();
  });
});

describe('the API given to apps', () => {
  it('announces through one polite live region', async () => {
    const { user } = setup();
    const region = liveRegion();
    expect(region).toHaveAttribute('aria-live', 'polite');
    await user.click(await screen.findByRole('button', { name: 'Announce from Tear Sheet' }));
    expect(region).toHaveTextContent('Hello from Tear Sheet.');
  });

  it('lets an app rename its window', async () => {
    const { user } = setup();
    await user.click(await screen.findByRole('button', { name: 'Rename Tear Sheet' }));
    expect(dialog('Tear Sheet: renamed')).toBeInTheDocument();
  });

  it('takes window commands from an app through sendShellCommand', async () => {
    const { user } = setup();
    await openFromKeyBar(user, /Console/);
    await openFromKeyBar(user, /Tape/);
    await user.click(await screen.findByRole('button', { name: 'Announce from Console' }));
    expect(dialog('Console')).toHaveAttribute('data-focused', 'true');

    let reply: string | null = null;
    act(() => {
      reply = sendShellCommand('snap left', 'terminal');
    });
    expect(reply).toBe('Snapped Tape left.');
    expect(dialog('Tape')).toHaveAttribute('data-snap', 'left');
  });
});
