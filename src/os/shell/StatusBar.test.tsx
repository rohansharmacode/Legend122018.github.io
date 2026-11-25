import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { links, tickerItems } from '../../content/site';
import { StatusBar, boardCells, formatLondonTime, type StatusBarProps } from './StatusBar';

function renderBar(overrides: Partial<StatusBarProps> = {}) {
  const props: StatusBarProps = {
    reducedMotion: true,
    theme: 'desk',
    onTheme: vi.fn(),
    onPlain: vi.fn(),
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

describe('board', () => {
  it('is a still row with a Next button when motion is reduced', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { container } = renderBar({ reducedMotion: true });
    const first = tickerItems.slice(0, 4).map((item) => item.label);
    expect(shownLabels(container)).toEqual(first);
    expect(screen.queryByRole('button', { name: 'Pause board' })).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(20_000);
    });
    expect(shownLabels(container)).toEqual(first);

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(shownLabels(container)).toEqual(tickerItems.slice(1, 5).map((item) => item.label));
  });

  it('steps every four seconds when motion is allowed, and can be paused', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { container } = renderBar({ reducedMotion: false });
    // While the board runs by itself there is no "Next" button.
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(shownLabels(container)[0]).toBe(tickerItems[1]?.label);

    await user.click(screen.getByRole('button', { name: 'Pause board' }));
    act(() => {
      vi.advanceTimersByTime(12_000);
    });
    expect(shownLabels(container)[0]).toBe(tickerItems[1]?.label);
    expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Run board' }));
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(shownLabels(container)[0]).toBe(tickerItems[2]?.label);
  });

  it('hides the moving row from screen readers and gives them a plain list instead', () => {
    const { container } = renderBar({ reducedMotion: false });
    expect(container.querySelector('.os-board__cells')).toHaveAttribute('aria-hidden', 'true');
    const list = screen.getByRole('list', { name: 'Results' });
    expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual(
      tickerItems.map((item) => item.detail),
    );
    // No live region here: the list is read once, not on every step.
    expect(container.querySelector('[aria-live]')).toBeNull();
    expect(container.querySelector('[role="status"]')).toBeNull();
  });
});

describe('status bar controls', () => {
  it('shows the desk name, a London clock and the email link from the content model', () => {
    renderBar();
    expect(screen.getByRole('heading', { level: 1, name: 'RS DESK' })).toBeInTheDocument();
    expect(screen.getByText('LON')).toBeInTheDocument();
    expect(screen.getByText(/^\d\d:\d\d$/)).toBeInTheDocument();
    const email = links.find((link) => link.id === 'email');
    expect(screen.getByRole('link', { name: 'Email' })).toHaveAttribute('href', email?.href);
  });

  it('reports the theme, plain view and shortcut buttons', async () => {
    const user = userEvent.setup();
    const { props } = renderBar({ theme: 'paper' });
    expect(screen.getByRole('button', { name: 'Paper' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Desk' }));
    expect(props.onTheme).toHaveBeenCalledWith('desk');
    await user.click(screen.getByRole('button', { name: 'Plain view' }));
    expect(props.onPlain).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Shortcuts' }));
    expect(props.onHelp).toHaveBeenCalledTimes(1);
  });
});
