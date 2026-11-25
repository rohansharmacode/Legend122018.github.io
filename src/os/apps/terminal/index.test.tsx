import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { site } from '../../../content/site';
import { getApp } from '../../registry';
import { COMMAND_EVENT, type CommandEventDetail } from '../../shell/commands';
import { createMockOs, renderApp } from '../../testing';
import TerminalApp from './index';
import { BOOT_COMMAND, HELP, PROMPT, READY } from './interpret';
import { ticketRows } from './text';
import { runSprt } from './sprt';
import { seededRandom } from './sprt.testutil';

function log(): HTMLElement {
  return screen.getByRole('log', { name: 'Console output' });
}

function input(): HTMLInputElement {
  return screen.getByRole('textbox', { name: 'Console command' });
}

/** The echo of the command the Console runs when it opens. */
const BOOT_ECHO = `${PROMPT} ${BOOT_COMMAND}`;

/** The lines of the log as text, without the echo of the boot command. */
function logLines(): string[] {
  const lines = Array.from(log().querySelectorAll('p')).map((line) => line.textContent ?? '');
  return lines[0] === BOOT_ECHO ? lines.slice(1) : lines;
}

async function type(user: ReturnType<typeof userEvent.setup>, command: string) {
  await user.click(input());
  await user.keyboard(`${command}{Enter}`);
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Console', () => {
  it('renders its title, a log with the ready line, a labelled input and a Run button', () => {
    renderApp(TerminalApp);
    expect(screen.getByRole('heading', { name: getApp('terminal').title })).toBeInTheDocument();
    expect(logLines()).toEqual([READY]);
    expect(input()).toHaveAttribute('type', 'text');
    expect(input()).toHaveAccessibleDescription(/Tab leaves the console/);
    expect(screen.getByRole('button', { name: 'Run' })).toHaveAttribute('type', 'submit');
  });

  it('runs a typed command on Enter, echoes it and empties the input', async () => {
    const user = userEvent.setup();
    renderApp(TerminalApp);
    await type(user, 'intro');
    expect(logLines()).toEqual([
      READY,
      'desk:/ > intro',
      site.identity.name,
      site.identity.headline,
    ]);
    expect(input()).toHaveValue('');
    expect(input()).toHaveFocus();
  });

  it('runs a typed command from the Run button', async () => {
    const user = userEvent.setup();
    renderApp(TerminalApp);
    await user.type(input(), 'quote MMSIM');
    await user.click(screen.getByRole('button', { name: 'Run' }));
    expect(logLines()[1]).toBe('desk:/ > quote MMSIM');
    expect(logLines()[2]).toMatch(/^MMSIM {2}Market-making simulator\. /);
  });

  it('ignores an empty line', async () => {
    const user = userEvent.setup();
    renderApp(TerminalApp);
    await type(user, '   ');
    expect(logLines()).toHaveLength(1);
  });

  it('prints the whole line at once, with no typewriter effect', async () => {
    const user = userEvent.setup();
    renderApp(TerminalApp);
    await type(user, 'help');
    expect(logLines()).toContain('Tab leaves the console. Up and Down recall commands.');
    expect(logLines()).toHaveLength(2 + HELP.length);
  });

  it('shows unknown input with a pointer to help', async () => {
    const user = userEvent.setup();
    renderApp(TerminalApp);
    await type(user, 'xyz');
    expect(logLines()[2]).toBe('"xyz" is not a listed symbol or command. Type help.');
  });

  it('runs a command from a chip', async () => {
    const user = userEvent.setup();
    renderApp(TerminalApp);
    const chips = screen.getByRole('group', { name: 'Common commands' });
    expect(within(chips).getAllByRole('button').map((chip) => chip.textContent)).toEqual([
      'help',
      'ticket',
      'intro',
      'current',
      'book',
      'tape',
      'files',
      'links',
      'flat',
    ]);
    await user.click(within(chips).getByRole('button', { name: 'tape' }));
    expect(logLines()[1]).toBe('desk:/ > tape');
    expect(logLines()).toHaveLength(2 + 8);
  });

  it('shows the links as real links', async () => {
    const user = userEvent.setup();
    renderApp(TerminalApp);
    // The ticket has the same links. Clear it, so only the lines of this command are left.
    await type(user, 'flat');
    await type(user, 'links');
    expect(within(log()).getByRole('link', { name: site.identity.email })).toHaveAttribute(
      'href',
      `mailto:${site.identity.email}`,
    );
    const github = within(log()).getByRole('link', { name: /github\.com\/rohansharmacode/ });
    expect(github).toHaveAttribute('href', 'https://github.com/rohansharmacode');
    expect(github).toHaveAttribute('target', '_blank');
    expect(github).toHaveAttribute('rel', expect.stringContaining('noopener'));
  });
});

describe('Console ticket', () => {
  function cards(): HTMLElement[] {
    return Array.from(log().querySelectorAll<HTMLElement>('.terminal-ticket'));
  }

  it('opens on the desk ticket: the echo, the card with the emblem, then the closing line', () => {
    renderApp(TerminalApp);
    const children = Array.from(log().children);
    expect(children.map((item) => item.className)).toEqual([
      'terminal-line terminal-line--echo',
      'terminal-ticket',
      'terminal-line terminal-line--out',
    ]);
    expect(children[0]).toHaveTextContent('desk:/ > ticket');
    expect(children[2]).toHaveTextContent(READY);
    const card = cards()[0] as HTMLElement;
    // The emblem is decoration. It is drawn from pixel rects at four times its 24 pixel grid.
    const emblem = card.querySelector('svg');
    expect(emblem).toHaveAttribute('aria-hidden', 'true');
    expect(emblem).toHaveAttribute('width', '96');
    expect(emblem?.querySelectorAll('rect').length).toBeGreaterThan(20);
    expect(within(card).getByText('RS DESK')).toBeInTheDocument();
  });

  it('shows every key with its values from the content model', () => {
    renderApp(TerminalApp);
    const card = cards()[0] as HTMLElement;
    const rows = ticketRows(site);
    expect(within(card).getAllByRole('term').map((term) => term.textContent)).toEqual(
      rows.map((row) => row.key),
    );
    const values = within(card).getAllByRole('definition');
    expect(values).toHaveLength(rows.reduce((sum, row) => sum + row.values.length, 0));
    for (const row of rows) {
      for (const value of row.values) {
        expect(card).toHaveTextContent(value.text);
      }
    }
  });

  it('makes the email address and the two profiles real links', () => {
    renderApp(TerminalApp);
    const links = within(cards()[0] as HTMLElement).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      `mailto:${site.identity.email}`,
      site.links.find((link) => link.id === 'github')?.href,
      site.links.find((link) => link.id === 'linkedin')?.href,
    ]);
    expect(links[0]).not.toHaveAttribute('target');
    expect(links[1]).toHaveAttribute('target', '_blank');
    expect(links[1]?.getAttribute('rel')).toContain('noopener');
  });

  it('prints the card again when ticket is typed, and keeps the boot run out of the history', async () => {
    const user = userEvent.setup();
    renderApp(TerminalApp);
    // Nothing to recall yet: the Console ran the boot command, not the visitor.
    await user.click(input());
    await user.keyboard('{ArrowUp}');
    expect(input()).toHaveValue('');
    await type(user, 'ticket');
    expect(cards()).toHaveLength(2);
    expect(logLines().filter((line) => line === READY)).toHaveLength(2);
  });

  it('does not take keyboard focus when it opens behind the focused window', () => {
    const frame = document.createElement('section');
    frame.setAttribute('role', 'dialog');
    frame.setAttribute('data-focused', 'false');
    document.body.append(frame);
    renderApp(TerminalApp, { container: frame });
    expect(input()).not.toHaveFocus();
    expect(document.body).toHaveFocus();
    frame.remove();
  });

  it('passes focus on to the input when its window is focused later', () => {
    const frame = document.createElement('section');
    frame.setAttribute('role', 'dialog');
    frame.setAttribute('data-focused', 'false');
    frame.tabIndex = -1;
    document.body.append(frame);
    renderApp(TerminalApp, { container: frame });
    expect(input()).not.toHaveFocus();
    act(() => frame.focus());
    expect(input()).toHaveFocus();
    // Focus that lands on something inside the window is left alone.
    act(() => log().focus());
    expect(log()).toHaveFocus();
    frame.remove();
  });

  it('takes keyboard focus when it opens in the focused window', () => {
    const frame = document.createElement('section');
    frame.setAttribute('role', 'dialog');
    frame.setAttribute('data-focused', 'true');
    document.body.append(frame);
    renderApp(TerminalApp, { container: frame });
    expect(input()).toHaveFocus();
    frame.remove();
  });
});

describe('Console actions', () => {
  it('opens an app by mnemonic through the shell', async () => {
    const user = userEvent.setup();
    const { os } = renderApp(TerminalApp);
    await type(user, 'mm go');
    expect(os.openApp).toHaveBeenCalledExactlyOnceWith('orderbook');
    expect(logLines()[2]).toBe('Opened Market Maker.');
  });

  it('opens a Listing with its symbol', async () => {
    const user = userEvent.setup();
    const { os } = renderApp(TerminalApp);
    await type(user, 'LST MMSIM');
    expect(os.openApp).toHaveBeenCalledExactlyOnceWith('viewer', { sym: 'MMSIM' });
    expect(logLines()[2]).toBe('Opened Listing: MMSIM.');
  });

  it('does not open anything for a bad symbol', async () => {
    const user = userEvent.setup();
    const { os } = renderApp(TerminalApp);
    await type(user, 'LST XYZ');
    expect(os.openApp).not.toHaveBeenCalled();
  });

  it('switches to the plain view', async () => {
    const user = userEvent.setup();
    const { os } = renderApp(TerminalApp);
    await type(user, 'plain');
    expect(logLines()[2]).toBe('Opening the plain view.');
    expect(os.setView).toHaveBeenCalledExactlyOnceWith('plain');
  });

  it('clears the log for flat and for clear, and tells screen readers', async () => {
    const user = userEvent.setup();
    const { os } = renderApp(TerminalApp);
    await type(user, 'intro');
    await type(user, 'flat');
    expect(logLines()).toEqual([]);
    expect(os.announce).toHaveBeenCalledWith('Console cleared.');
    await type(user, 'intro');
    await type(user, 'clear');
    expect(logLines()).toEqual([]);
  });

  it('sends window and theme commands to the shell and prints its reply', async () => {
    const user = userEvent.setup();
    const seen: [string, string | undefined][] = [];
    const replies: Record<string, string> = {
      next: 'Focus: Tape.',
      close: 'Closed Tape.',
      'snap left': 'Snapped Tape left.',
      paper: 'Theme: paper.',
    };
    const listener = (event: Event) => {
      const { detail } = event as CustomEvent<CommandEventDetail>;
      seen.push([detail.input, detail.from]);
      detail.reply = replies[detail.input] ?? '';
    };
    window.addEventListener(COMMAND_EVENT, listener);
    try {
      const { os } = renderApp(TerminalApp, { windowId: 'w3' });
      await type(user, 'next');
      await type(user, 'SNAP Left');
      await type(user, 'paper');
      await type(user, 'close');
      expect(logLines()).toEqual([
        READY,
        'desk:/ > next',
        'Focus: Tape.',
        'desk:/ > SNAP Left',
        'Snapped Tape left.',
        'desk:/ > paper',
        'Theme: paper.',
        'desk:/ > close',
        'Closed Tape.',
      ]);
      expect(seen).toEqual([
        ['next', 'w3'],
        ['snap left', 'w3'],
        ['paper', 'w3'],
        ['close', 'w3'],
      ]);
      // The shell does the work. The Console does not close or open anything itself.
      expect(os.closeWindow).not.toHaveBeenCalled();
      expect(os.openApp).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener(COMMAND_EVENT, listener);
    }
  });

  it('does not bother the shell with a bad snap side', async () => {
    const user = userEvent.setup();
    const listener = vi.fn();
    window.addEventListener(COMMAND_EVENT, listener);
    try {
      renderApp(TerminalApp);
      await type(user, 'snap up');
      expect(logLines()[2]).toBe('snap takes left, right, full or restore.');
      expect(listener).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener(COMMAND_EVENT, listener);
    }
  });

  it('says so when the shell does not answer a window command', async () => {
    const user = userEvent.setup();
    renderApp(TerminalApp);
    await type(user, 'next');
    expect(logLines()[2]).toBe(
      'The desk did not answer "next". Use the window buttons or the status bar.',
    );
  });
});

describe('Console keyboard', () => {
  it('recalls commands with Up and Down', async () => {
    const user = userEvent.setup();
    renderApp(TerminalApp);
    await type(user, 'intro');
    await type(user, 'tape');
    await user.keyboard('boo');
    await user.keyboard('{ArrowUp}');
    expect(input()).toHaveValue('tape');
    await user.keyboard('{ArrowUp}');
    expect(input()).toHaveValue('intro');
    await user.keyboard('{ArrowUp}');
    expect(input()).toHaveValue('intro');
    await user.keyboard('{ArrowDown}');
    expect(input()).toHaveValue('tape');
    await user.keyboard('{ArrowDown}');
    expect(input()).toHaveValue('boo');
    await user.keyboard('{ArrowDown}');
    expect(input()).toHaveValue('boo');
  });

  it('runs a recalled command', async () => {
    const user = userEvent.setup();
    renderApp(TerminalApp);
    await type(user, 'intro');
    await user.keyboard('{ArrowUp}{Enter}');
    expect(logLines().filter((line) => line === 'desk:/ > intro')).toHaveLength(2);
  });

  it('completes with Tab when there is text to complete, and keeps focus', async () => {
    const user = userEvent.setup();
    const { os } = renderApp(TerminalApp);
    await user.click(input());
    await user.keyboard('qu');
    await user.tab();
    expect(input()).toHaveValue('quote ');
    expect(input()).toHaveFocus();
    expect(os.announce).toHaveBeenCalledWith('Completed: quote');
    await user.keyboard('mms');
    await user.tab();
    expect(input()).toHaveValue('quote MMSIM');
    expect(input()).toHaveFocus();
  });

  it('lets Tab leave when there is nothing to complete', async () => {
    const user = userEvent.setup();
    renderApp(TerminalApp);
    await user.click(input());
    await user.keyboard('quote MMSIM');
    await user.tab();
    expect(input()).toHaveValue('quote MMSIM');
    expect(screen.getByRole('button', { name: 'Run' })).toHaveFocus();
  });

  it('lets Tab leave an empty input, and Shift+Tab always goes back', async () => {
    const user = userEvent.setup();
    renderApp(TerminalApp);
    await user.click(input());
    await user.tab();
    expect(screen.getByRole('button', { name: 'Run' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(input()).toHaveFocus();
    await user.keyboard('qu');
    await user.tab({ shift: true });
    expect(input()).toHaveValue('qu');
    // Back into the log: on its last link while the ticket is there.
    expect(log().contains(document.activeElement)).toBe(true);
  });

  it('completes on the first Tab and leaves on the second', async () => {
    const user = userEvent.setup();
    renderApp(TerminalApp);
    const cases: [string, string][] = [
      ['he', 'help'],
      ['read bo', 'read book/'],
      ['ch', 'CHESS'],
      ['qu', 'quote '],
    ];
    for (const [start, completed] of cases) {
      await user.clear(input());
      await user.click(input());
      await user.keyboard(start);
      await user.tab();
      expect(input(), start).toHaveValue(completed);
      expect(input(), start).toHaveFocus();
      // The completed text gives nothing more, so this Tab moves on and changes nothing.
      await user.tab();
      expect(input(), start).toHaveValue(completed);
      expect(screen.getByRole('button', { name: 'Run' }), start).toHaveFocus();
    }
  });

  it('lets Tab leave at once when the text matches nothing', async () => {
    const user = userEvent.setup();
    const { os } = renderApp(TerminalApp);
    await user.click(input());
    await user.keyboard('zz');
    await user.tab();
    expect(input()).toHaveValue('zz');
    expect(screen.getByRole('button', { name: 'Run' })).toHaveFocus();
    expect(os.announce).not.toHaveBeenCalled();
  });
});

describe('Console egg', () => {
  /** A seed whose run has at least two rows, so the timing can be seen. */
  function seedWithRows(): number {
    for (let seed = 1; seed < 500; seed += 1) {
      if (runSprt(seededRandom(seed)).rows.length >= 2) {
        return seed;
      }
    }
    throw new Error('No seed gives a run with rows.');
  }

  function submit(command: string) {
    fireEvent.change(input(), { target: { value: command } });
    fireEvent.submit(input());
  }

  it('prints the header and the verdict together with reduced motion, and no rows', () => {
    vi.spyOn(Math, 'random').mockImplementation(seededRandom(seedWithRows()));
    renderApp(TerminalApp, { os: createMockOs({ reducedMotion: true }) });
    submit('sprt');
    const lines = logLines();
    expect(lines).toHaveLength(5);
    expect(lines[1]).toBe('desk:/ > sprt');
    expect(lines[2]).toBe('Sequential test on a simulated coin. Demo only, not match data.');
    expect(lines[3]).toMatch(/^Accept H[01] after \d+ flips \(simulated\)\.$/);
    expect(lines[4]).toBe('The chess engine gates each change on a test like this.');
  });

  it('prints the rows one by one when motion is allowed', () => {
    vi.useFakeTimers();
    const seed = seedWithRows();
    const expected = runSprt(seededRandom(seed));
    vi.spyOn(Math, 'random').mockImplementation(seededRandom(seed));
    renderApp(TerminalApp);
    submit('sprt');
    expect(logLines()).toHaveLength(3);

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(logLines()).toHaveLength(4);
    expect(logLines()[3]).toMatch(/^flips \d+\s+LLR [+-]\d+\.\d\d {3}bounds -2\.94, \+2\.94$/);

    act(() => {
      vi.advanceTimersByTime(150 * 20);
    });
    const lines = logLines();
    // Only the checkpoint rows opt out of the live region. The header and verdict are read out.
    const quiet = Array.from(log().querySelectorAll('p[aria-live="off"]'));
    expect(quiet.map((line) => line.textContent)).toEqual(
      lines.filter((line) => line.startsWith('flips ')),
    );
    expect(log()).not.toHaveAttribute('aria-live');
    expect(lines.filter((line) => line.startsWith('flips '))).toHaveLength(expected.rows.length);
    expect(lines.filter((line) => line.startsWith('flips ')).length).toBeLessThanOrEqual(10);
    expect(lines[lines.length - 2]).toBe(
      `Accept ${expected.verdict} after ${expected.flips} flips (simulated).`,
    );
  });

  it('prints the rest at once when another command arrives, and keeps the order', () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockImplementation(seededRandom(seedWithRows()));
    renderApp(TerminalApp);
    submit('sprt');
    submit('intro');
    const lines = logLines();
    const verdict = lines.findIndex((line) => line.startsWith('Accept H'));
    expect(verdict).toBeGreaterThan(2);
    expect(lines.indexOf('desk:/ > intro')).toBe(verdict + 2);
    // Rows printed in a rush are still quiet. Nothing else is.
    const quiet = Array.from(log().querySelectorAll('p[aria-live="off"]'));
    expect(quiet.map((line) => line.textContent)).toEqual(
      lines.filter((line) => line.startsWith('flips ')),
    );
    // Nothing is left to print later.
    act(() => {
      vi.advanceTimersByTime(150 * 20);
    });
    expect(logLines()).toEqual(lines);
  });

  it('leaves the log where the visitor scrolled it while rows print', () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockImplementation(seededRandom(seedWithRows()));
    renderApp(TerminalApp);
    const element = log();
    // jsdom has no layout, so give the log a size: 1000 high, 200 in view.
    Object.defineProperty(element, 'scrollHeight', { configurable: true, value: 1000 });
    Object.defineProperty(element, 'clientHeight', { configurable: true, value: 200 });
    submit('sprt');
    expect(element.scrollTop).toBe(1000);

    // The visitor scrolls up to read.
    element.scrollTop = 300;
    fireEvent.scroll(element);
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(logLines()).toHaveLength(4);
    expect(element.scrollTop).toBe(300);

    // Back near the end: the log follows new rows again.
    element.scrollTop = 790;
    fireEvent.scroll(element);
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(element.scrollTop).toBe(1000);

    // Scrolled up again, a command from the visitor returns to the newest line.
    element.scrollTop = 300;
    fireEvent.scroll(element);
    submit('intro');
    expect(element.scrollTop).toBe(1000);
  });

  it('stops its timer when the window closes', () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockImplementation(seededRandom(seedWithRows()));
    const start = vi.spyOn(window, 'setInterval');
    const stop = vi.spyOn(window, 'clearInterval');
    const { unmount } = renderApp(TerminalApp);
    submit('sprt');
    expect(start).toHaveBeenCalledTimes(1);
    expect(stop).not.toHaveBeenCalled();
    unmount();
    expect(stop).toHaveBeenCalledExactlyOnceWith(start.mock.results[0]?.value);
  });
});
