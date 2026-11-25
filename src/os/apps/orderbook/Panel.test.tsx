import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockOs } from '../../testing';
import Panel, { STEP_MS, SUMMARY_MS } from './Panel';

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
}

function renderPanel(reducedMotion = false) {
  const os = createMockOs({ reducedMotion });
  render(<Panel os={os} />);
  return os;
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function fills(): number {
  const term = screen.getByText('Fills');
  return Number(term.nextElementSibling?.textContent);
}

function logLines(): string[] {
  return within(screen.getByRole('log')).getAllByRole('listitem').map((item) => item.textContent ?? '');
}

function sendOrder(size: string, side: 'Buy' | 'Sell' = 'Buy') {
  fireEvent.change(screen.getByLabelText('Order size'), { target: { value: size } });
  fireEvent.click(screen.getByRole('button', { name: side }));
}

beforeEach(() => {
  vi.useFakeTimers();
  setHidden(false);
});

afterEach(() => {
  vi.useRealTimers();
  setHidden(false);
});

describe('controls', () => {
  it('are real labelled form controls', () => {
    renderPanel();
    for (const name of ['Pause', 'Step', 'Reset', 'Fire news jump', 'Buy', 'Sell']) {
      expect(screen.getByRole('button', { name })).toBeInstanceOf(HTMLButtonElement);
    }
    expect(within(screen.getByRole('group', { name: 'Speed' })).getAllByRole('radio')).toHaveLength(2);
    expect(screen.getByRole('radio', { name: '1x' })).toBeChecked();
    expect(within(screen.getByRole('group', { name: 'Toxic flow' })).getAllByRole('radio')).toHaveLength(3);
    expect(screen.getByRole('radio', { name: 'off' })).toBeChecked();
    expect(screen.getByRole('slider', { name: 'Inventory skew' })).toHaveValue('0.5');
    expect(screen.getByRole('textbox', { name: 'Order size' })).toHaveValue('10');
  });

  it('puts focus on the run button when the panel arrives', () => {
    renderPanel();
    expect(screen.getByRole('button', { name: 'Pause' })).toHaveFocus();
  });

  it('shows the ladder as a table with the agent quotes tagged', () => {
    renderPanel(true);
    const table = screen.getByRole('table', { name: /B is a bid, A is an ask/ });
    expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'Bid size',
      'Price',
      'Ask size',
    ]);
    expect(within(table).getAllByRole('rowheader')).toHaveLength(17);
    expect(within(table).getByRole('rowheader', { name: '100.0 mid' })).toBeInTheDocument();
    expect(within(table).getByText('MM 5 B')).toBeInTheDocument();
    expect(within(table).getByText('5 A MM')).toBeInTheDocument();
  });

  it('shows the label for the toy figures and the seed', () => {
    renderPanel(true);
    expect(
      screen.getByText('Figures on this panel come from the toy. They are not results from the real simulator.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Seed').nextElementSibling).toHaveTextContent('42');
    expect(screen.getByText('Inventory').nextElementSibling).toHaveTextContent('0');
  });

  it('moves the skew and the choices', () => {
    renderPanel(true);
    fireEvent.change(screen.getByRole('slider', { name: 'Inventory skew' }), { target: { value: '0.8' } });
    expect(screen.getByRole('slider', { name: 'Inventory skew' })).toHaveValue('0.8');
    expect(screen.getByText('0.8')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: '25%' }));
    expect(screen.getByRole('radio', { name: '25%' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: '4x' }));
    expect(screen.getByRole('radio', { name: '4x' })).toBeChecked();
  });
});

describe('the clock', () => {
  it('runs by itself when motion is allowed', () => {
    renderPanel();
    advance(STEP_MS * 20);
    expect(fills()).toBeGreaterThan(0);
    expect(screen.getByRole('table', { name: 'Recent trades' })).toBeInTheDocument();
  });

  it('runs four times as fast at 4x', () => {
    renderPanel(true);
    fireEvent.click(screen.getByRole('radio', { name: '4x' }));
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    advance(STEP_MS * 5);
    const fast = fills();
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    fireEvent.click(screen.getByRole('radio', { name: '1x' }));
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    advance(STEP_MS * 20);
    expect(fills()).toBe(fast);
  });

  it('pauses and runs from the button', () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    const before = fills();
    advance(STEP_MS * 20);
    expect(fills()).toBe(before);
    expect(screen.getByRole('button', { name: 'Run' })).toBeInTheDocument();
  });

  it('under reduced motion moves only on Step, until Run is pressed', () => {
    renderPanel(true);
    expect(screen.getByRole('button', { name: 'Run' })).toBeInTheDocument();
    advance(STEP_MS * 20);
    expect(fills()).toBe(0);
    expect(screen.getByText('No trades yet.')).toBeInTheDocument();

    for (let i = 0; i < 10; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'Step' }));
    }
    const stepped = fills();
    expect(stepped).toBeGreaterThan(0);
    advance(STEP_MS * 20);
    expect(fills()).toBe(stepped);

    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    advance(STEP_MS * 20);
    expect(fills()).toBeGreaterThan(stepped);
  });

  it('pauses when the window loses focus and stays paused', () => {
    renderPanel();
    fireEvent.blur(window);
    expect(screen.getByRole('button', { name: 'Run' })).toBeInTheDocument();
    expect(logLines().at(-1)).toBe('Paused. The window lost focus.');
    const before = fills();
    fireEvent.focus(window);
    advance(STEP_MS * 10);
    expect(fills()).toBe(before);
  });

  it('pauses when the tab is hidden', () => {
    renderPanel();
    setHidden(true);
    fireEvent(document, new Event('visibilitychange'));
    expect(screen.getByRole('button', { name: 'Run' })).toBeInTheDocument();
  });

  it('does not start running in a hidden tab', () => {
    setHidden(true);
    renderPanel();
    expect(screen.getByRole('button', { name: 'Run' })).toBeInTheDocument();
  });

  it('toggles with Space on the ladder', () => {
    renderPanel(true);
    const ladder = screen.getByRole('group', { name: /Depth ladder/ });
    expect(ladder).toHaveAttribute('tabindex', '0');
    fireEvent.keyDown(ladder, { key: ' ' });
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    fireEvent.keyDown(ladder, { key: ' ' });
    expect(screen.getByRole('button', { name: 'Run' })).toBeInTheDocument();
  });

  it('stops the clock when the window closes', () => {
    const { unmount } = render(<Panel os={createMockOs()} />);
    // Run long enough to have the step clock and the summary timer both waiting.
    advance(STEP_MS * 3);
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    const clear = vi.spyOn(window, 'clearInterval');
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    advance(STEP_MS * 5);
    expect(vi.getTimerCount()).toBe(0);
    expect(clear).toHaveBeenCalledTimes(1);
    clear.mockRestore();
  });
});

describe('screen reader text', () => {
  it('changes at most once every few seconds while the model runs', () => {
    renderPanel();
    const status = screen.getByRole('status');
    const first = status.textContent;
    expect(first).toMatch(/^Running\. Mid 100\.0\./);

    advance(SUMMARY_MS - 100);
    expect(fills()).toBeGreaterThan(0);
    expect(status.textContent).toBe(first);

    advance(200);
    const second = status.textContent;
    expect(second).not.toBe(first);

    advance(SUMMARY_MS - 300);
    expect(status.textContent).toBe(second);
  });

  it('keeps the fill log quiet and announces only what the visitor did', () => {
    const os = renderPanel();
    expect(screen.getByRole('log', { name: 'Fill log' })).toHaveAttribute('aria-live', 'off');
    advance(STEP_MS * 20);
    expect(os.announce).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Fire news jump' }));
    expect(os.announce).toHaveBeenCalledTimes(1);
    expect(os.announce).toHaveBeenLastCalledWith(expect.stringMatching(/^News jump: mid (up|down) \d+ ticks/));

    sendOrder('500');
    expect(os.announce).toHaveBeenCalledTimes(2);
    expect(os.announce).toHaveBeenLastCalledWith('Order rejected. The size limit is 100.');
  });
});

describe('manual orders and the kill switch', () => {
  it('fills an order against the agent quote', () => {
    renderPanel(true);
    sendOrder('3', 'Buy');
    expect(logLines().slice(-2)).toEqual(['You bought 3. Average price 100.10.', 'Agent sold 3 at 100.1.']);
    expect(screen.getByText('Inventory').nextElementSibling).toHaveTextContent('−3');
    const profit = screen.getByText('Toy P&L').nextElementSibling;
    expect(profit).toHaveTextContent('▲ +3 ticks');
    expect(profit).toHaveClass('orderbook__up');
    const row = within(screen.getByRole('table', { name: 'Recent trades' })).getAllByRole('row')[1];
    expect(row).toHaveTextContent('▲ Buy');
    expect(row).toHaveTextContent('MM');
  });

  it('marks a loss with an arrow and a sign as well as colour', () => {
    renderPanel(true);
    // From flat, a news jump always fills the stale quote at a loss.
    fireEvent.click(screen.getByRole('button', { name: 'Fire news jump' }));
    const profit = screen.getByText('Toy P&L').nextElementSibling;
    expect(profit).toHaveClass('orderbook__down');
    expect(profit?.textContent).toMatch(/^▼ −\d+ ticks$/);
    expect(screen.getByText('Inventory').nextElementSibling?.textContent).toMatch(/^[+−]5$/);
  });

  it('trips the kill switch on a fat finger and flashes when motion is allowed', () => {
    renderPanel();
    sendOrder('10000');
    const banner = screen.getByRole('alert');
    expect(banner).toHaveTextContent(
      'RISK DESK: order rejected. Size 10,000 is over the limit of 100. Kill switch tripped. Agent quotes pulled.',
    );
    expect(logLines().at(-1)).toBe('Order rejected by the risk desk.');
    expect(screen.queryByText(/MM \d B/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\d A MM/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /Depth ladder/ })).toHaveClass('orderbook__ladder--flash');

    const resetKill = within(banner).getByRole('button', { name: 'Reset kill switch' });
    resetKill.focus();
    fireEvent.click(resetKill);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    // The button left with the banner. Focus must not fall to the page.
    expect(screen.getByRole('button', { name: 'Run' })).toHaveFocus();
    expect(screen.getByText(/MM \d B/)).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /Depth ladder/ })).not.toHaveClass('orderbook__ladder--flash');
    expect(logLines().at(-1)).toBe('Kill switch reset. Agent quoting again.');
  });

  it('does not flash under reduced motion', () => {
    renderPanel(true);
    sendOrder('10000', 'Sell');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(logLines().at(-1)).toBe('Order rejected by the risk desk.');
    expect(screen.getByRole('group', { name: /Depth ladder/ })).not.toHaveClass('orderbook__ladder--flash');
  });

  it('clears the banner on Reset', () => {
    renderPanel(true);
    sendOrder('10000');
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(logLines()).toEqual(['Reset to seed 42.']);
    expect(screen.getByText('MM 5 B')).toBeInTheDocument();
  });
});
