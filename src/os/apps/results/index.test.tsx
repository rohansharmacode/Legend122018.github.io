import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { awards, competitions } from '../../../content/site';
import { getApp } from '../../registry';
import { renderApp } from '../../testing';
import ResultsApp from './index';
import { tapeRows } from './rows';

function toggles(): HTMLElement[] {
  return within(screen.getByRole('table')).getAllByRole('button');
}

describe('Tape', () => {
  it('is a real table with three column headers and one row per competition', () => {
    renderApp(ResultsApp);
    expect(screen.getByRole('heading', { name: getApp('results').title })).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Competition results, newest first' });
    expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'Date',
      'Event',
      'Result',
    ]);
    expect(within(table).getAllByRole('rowheader')).toHaveLength(competitions.length);
    // One header row, then one row per competition. No detail row is open at the start.
    expect(within(table).getAllByRole('row')).toHaveLength(competitions.length + 1);
  });

  it('lists the events newest first, with the result as given', () => {
    renderApp(ResultsApp);
    const rows = tapeRows();
    expect(toggles().map((button) => button.textContent?.replace(/^[>v]/, ''))).toEqual(
      rows.map((row) => row.event),
    );
    for (const row of rows) {
      expect(screen.getAllByText(row.result).length).toBeGreaterThan(0);
    }
    expect(screen.getByRole('table').textContent).not.toContain('%');
  });

  it('has no sort controls', () => {
    renderApp(ResultsApp);
    for (const header of screen.getAllByRole('columnheader')) {
      expect(header).not.toHaveAttribute('aria-sort');
      expect(within(header).queryByRole('button')).toBeNull();
    }
  });

  it('toggles the detail of a row, one row at a time', () => {
    renderApp(ResultsApp);
    const rows = tapeRows();
    const [first, second] = toggles();
    expect(first).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(first as HTMLElement);
    expect(first).toHaveAttribute('aria-expanded', 'true');
    const detail = document.getElementById(first?.getAttribute('aria-controls') ?? '');
    expect(detail?.textContent).toBe(rows[0]?.detail.join(' '));

    fireEvent.click(second as HTMLElement);
    expect(first).toHaveAttribute('aria-expanded', 'false');
    expect(second).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(rows[1]?.detail.join(' ') ?? '')).toBeInTheDocument();

    fireEvent.click(second as HTMLElement);
    expect(second).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getAllByRole('row')).toHaveLength(competitions.length + 1);
  });

  it('moves between rows with Up and Down and stops at the ends', () => {
    renderApp(ResultsApp);
    const buttons = toggles();
    const last = buttons.length - 1;
    buttons[0]?.focus();
    fireEvent.keyDown(buttons[0] as HTMLElement, { key: 'ArrowUp' });
    expect(buttons[0]).toHaveFocus();
    fireEvent.keyDown(buttons[0] as HTMLElement, { key: 'ArrowDown' });
    expect(buttons[1]).toHaveFocus();
    fireEvent.keyDown(buttons[1] as HTMLElement, { key: 'End' });
    expect(buttons[last]).toHaveFocus();
    fireEvent.keyDown(buttons[last] as HTMLElement, { key: 'ArrowDown' });
    expect(buttons[last]).toHaveFocus();
    // Moving does not open anything.
    expect(buttons.every((button) => button.getAttribute('aria-expanded') === 'false')).toBe(true);
  });

  it('lists the earlier record, one line per entry', () => {
    renderApp(ResultsApp);
    expect(screen.getByRole('heading', { name: 'Earlier record' })).toBeInTheDocument();
    const list = within(screen.getByRole('list', { name: 'Earlier record' }));
    expect(list.getAllByRole('listitem')).toHaveLength(awards.length);
    for (const award of awards) {
      expect(list.getByText(new RegExp(award.detail.slice(0, 30).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeInTheDocument();
    }
  });
});
