import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { headlineResults, tickerItems } from '../../content/site';
import {
  StatusBar,
  boardCells,
  formatLondonTime,
  tickerOnly,
  type StatusBarProps,
} from './StatusBar';

/** The ticker leaves out what the Summary tiles already show. */
const ITEMS = tickerOnly();

function renderBar(overrides: Partial<StatusBarProps> = {}) {
  const props: StatusBarProps = {
    reducedMotion: true,
    themeOpen: false,
    themeButton: createRef<HTMLButtonElement>(),
    onThemes: vi.fn(),
    onReset: vi.fn(),
    onPlain: vi.fn(),
    onContact: vi.fn(),
    onHelp: vi.fn(),
    helpOpen: false,
    helpButton: createRef<HTMLButtonElement>(),
    ...overrides,
  };
  return { props, ...render(<StatusBar {...props} />) };
}

function shownLabels(container: HTMLElement): (string | null)[] {
  return [...container.querySelectorAll('.os-board__label')].map((item) => item.textContent);
}

afterEach(() => {
  vi.useRealTimers();
});

describe('formatLondonTime', () => {
  it('gives London time on a 24-hour clock, in winter and in summer', () => {
    expect(formatLondonTime(new Date('2026-11-25T14:32:10Z'))).toBe('14:32');
    expect(formatLondonTime(new Date('2026-07-01T23:05:00Z'))).toBe('00:05');
    expect(formatLondonTime(new Date('2026-01-01T00:07:00Z'))).toBe('00:07');
  });
});

describe('tickerOnly', () => {
  it('leaves out every item that a Summary tile already shows', () => {
    const tiles = new Set(headlineResults.map((result) => result.sentence));
    expect(ITEMS.length).toBe(tickerItems.length - headlineResults.length);
    expect(ITEMS.some((item) => tiles.has(item.detail))).toBe(false);
    expect(ITEMS).toEqual(tickerItems.filter((item) => !tiles.has(item.detail)));
  });
});

describe('boardCells', () => {
  it('takes a run of items and wraps round the end', () => {
    const items = ['a', 'b', 'c', 'd', 'e'];
    expect(boardCells(items, 0, 4)).toEqual(['a', 'b', 'c', 'd']);
    expect(boardCells(items, 3, 4)).toEqual(['d', 'e', 'a', 'b']);
    expect(boardCells(items, 12, 2)).toEqual(['c', 'd']);
  });

  it('never repeats an item when the list is short', () => {
    expect(boardCells(['a', 'b'], 1, 4)).toEqual(['b', 'a']);
    expect(boardCells([], 0, 4)).toEqual([]);
  });
});

describe('ticker', () => {
  it('is a still row with a Next result button when motion is reduced', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { container } = renderBar({ reducedMotion: true });
    const first = ITEMS.slice(0, 2).map((item) => item.label);
    expect(shownLabels(container)).toEqual(first);
    expect(screen.queryByRole('button', { name: 'Pause ticker' })).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(20_000);
    });
    expect(shownLabels(container)).toEqual(first);

    await user.click(screen.getByRole('button', { name: 'Next result' }));
    expect(shownLabels(container)).toEqual(ITEMS.slice(1, 3).map((item) => item.label));
  });

  it('steps every four seconds when motion is allowed, and can be paused', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { container } = renderBar({ reducedMotion: false });
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(shownLabels(container)[0]).toBe(ITEMS[1]?.label);

    await user.click(screen.getByRole('button', { name: 'Pause ticker' }));
    act(() => {
      vi.advanceTimersByTime(12_000);
    });
    expect(shownLabels(container)[0]).toBe(ITEMS[1]?.label);
    expect(screen.getByRole('button', { name: 'Next result' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Play ticker' }));
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(shownLabels(container)[0]).toBe(ITEMS[2]?.label);
  });

  it('adds "Next result" after the pause button while the ticker is paused', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { container } = renderBar({ reducedMotion: false });
    const names = () => screen.getAllByRole('button').map((button) => button.textContent);
    const running = names();
    expect(running.slice(0, 2)).toEqual(['Pause ticker', 'Reset desk']);
    await user.click(screen.getByRole('button', { name: 'Pause ticker' }));
    expect(names()).toEqual(['Play ticker', 'Next result', ...running.slice(1)]);
    // The toggle keeps one width for both words.
    expect(screen.getByRole('button', { name: 'Play ticker' })).toHaveClass('os-board__toggle');

    // While paused, "Next result" steps at once and the ticker stays still.
    await user.click(screen.getByRole('button', { name: 'Next result' }));
    expect(shownLabels(container)[0]).toBe(ITEMS[1]?.label);
    act(() => {
      vi.advanceTimersByTime(8000);
    });
    expect(shownLabels(container)[0]).toBe(ITEMS[1]?.label);
    // Playing again takes the button away and steps every four seconds.
    await user.click(screen.getByRole('button', { name: 'Play ticker' }));
    expect(screen.queryByRole('button', { name: 'Next result' })).not.toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(shownLabels(container)[0]).toBe(ITEMS[2]?.label);
  });

  it('gives each cell its full sentence as a tooltip, for short labels such as MAX DD', () => {
    const { container } = renderBar({ reducedMotion: true });
    const cells = [...container.querySelectorAll('.os-board__cell')];
    expect(cells.map((cell) => cell.getAttribute('title'))).toEqual(
      ITEMS.slice(0, 2).map((item) => item.detail),
    );
  });

  it('hides the moving row from screen readers and gives them a plain list instead', () => {
    const { container } = renderBar({ reducedMotion: false });
    expect(container.querySelector('.os-board__cells')).toHaveAttribute('aria-hidden', 'true');
    const list = screen.getByRole('list', { name: 'Results' });
    expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual(
      ITEMS.map((item) => item.detail),
    );
    // No live region here: the list is read once, not on every step.
    expect(container.querySelector('[aria-live]')).toBeNull();
    expect(container.querySelector('[role="status"]')).toBeNull();
  });
});

describe('status bar controls', () => {
  it('shows the desk name and a London clock', () => {
    renderBar();
    expect(screen.getByRole('heading', { level: 1, name: 'RS DESK' })).toBeInTheDocument();
    expect(screen.getByText('LON')).toBeInTheDocument();
    expect(screen.getByText(/^\d\d:\d\d$/)).toBeInTheDocument();
  });

  it('has no focused-window, session or frame-time readout, and no email link', () => {
    renderBar({ reducedMotion: false });
    expect(screen.queryByText(/SESSION|TICK|Focused window/)).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('has no sound or scan line switch', () => {
    renderBar();
    expect(screen.queryByText(/SND|CRT/)).not.toBeInTheDocument();
  });

  it('puts the buttons in the order of the spec', () => {
    renderBar({ reducedMotion: false });
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Pause ticker',
      'Reset desk',
      'Theme',
      'Plain view',
      'Contact',
      'Help',
    ]);
  });

  it('reports reset, theme, plain view, contact and help', async () => {
    const user = userEvent.setup();
    const { props } = renderBar({ themeOpen: true });
    const theme = screen.getByRole('button', { name: 'Theme' });
    expect(theme).toHaveAttribute('aria-expanded', 'true');
    expect(theme).toHaveAttribute('aria-haspopup', 'dialog');
    expect(screen.queryByRole('button', { name: 'Dark' })).not.toBeInTheDocument();
    await user.click(theme);
    expect(props.onThemes).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Reset desk' }));
    expect(props.onReset).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Plain view' }));
    expect(props.onPlain).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Contact' }));
    expect(props.onContact).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Help' }));
    expect(props.onHelp).toHaveBeenCalledTimes(1);
  });
});
