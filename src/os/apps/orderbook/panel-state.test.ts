import { describe, expect, it } from 'vitest';
import { DEFAULT_SEED, createSim } from './engine';
import {
  LOG_LENGTH,
  initPanel,
  panelReducer,
  parseOrderSize,
  signed,
  summarise,
  ticks,
  type PanelAction,
  type PanelState,
} from './panel-state';

function play(state: PanelState, actions: PanelAction[]): PanelState {
  return actions.reduce(panelReducer, state);
}

function lastLine(state: PanelState): string | undefined {
  return state.log.at(-1)?.text;
}

describe('text helpers', () => {
  it('always shows a sign, with a true minus', () => {
    expect(signed(3)).toBe('+3');
    expect(signed(0)).toBe('0');
    expect(signed(-3)).toBe('−3');
  });

  it('counts ticks', () => {
    expect(ticks(1)).toBe('1 tick');
    expect(ticks(2)).toBe('2 ticks');
    expect(ticks(0)).toBe('0 ticks');
  });

  it('reads an order size', () => {
    expect(parseOrderSize('10')).toBe(10);
    expect(parseOrderSize(' 100 ')).toBe(100);
    expect(parseOrderSize('10,000')).toBe(10000);
    expect(parseOrderSize('0')).toBeNull();
    expect(parseOrderSize('')).toBeNull();
    expect(parseOrderSize('-5')).toBeNull();
    expect(parseOrderSize('2.5')).toBeNull();
    expect(parseOrderSize('1e4')).toBeNull();
    expect(parseOrderSize('ten')).toBeNull();
  });
});

describe('run, pause and step', () => {
  it('starts the way it is told to', () => {
    expect(initPanel(true).running).toBe(true);
    expect(initPanel(false).running).toBe(false);
    expect(initPanel(false).sim).toEqual(createSim(DEFAULT_SEED, { skew: 0.5, toxic: 0 }));
  });

  it('ticks only while running', () => {
    const paused = initPanel(false);
    expect(panelReducer(paused, { type: 'tick' })).toBe(paused);
    expect(panelReducer(initPanel(true), { type: 'tick' }).sim.step).toBe(1);
  });

  it('steps once and pauses', () => {
    const next = panelReducer(initPanel(true), { type: 'step' });
    expect(next.sim.step).toBe(1);
    expect(next.running).toBe(false);
  });

  it('toggles', () => {
    const running = panelReducer(initPanel(false), { type: 'toggle' });
    expect(running.running).toBe(true);
    expect(panelReducer(running, { type: 'toggle' }).running).toBe(false);
  });

  it('pauses when the window goes away, and says so once', () => {
    const away = panelReducer(initPanel(true), { type: 'away' });
    expect(away.running).toBe(false);
    expect(lastLine(away)).toBe('Paused. The window lost focus.');
    expect(panelReducer(away, { type: 'away' })).toBe(away);
  });

  it('gives the same state for the same actions', () => {
    const actions: PanelAction[] = [
      { type: 'step' },
      { type: 'skew', value: 0.8 },
      { type: 'toxic', value: 0.25 },
      { type: 'toggle' },
      ...Array.from({ length: 200 }, (): PanelAction => ({ type: 'tick' })),
      { type: 'news' },
      { type: 'order', side: 'sell', text: '40' },
      { type: 'step' },
    ];
    expect(play(initPanel(false), actions)).toEqual(play(initPanel(false), actions));
  });

  it('logs the agent fills and keeps the log short', () => {
    const state = play(
      initPanel(true),
      Array.from({ length: 400 }, (): PanelAction => ({ type: 'tick' })),
    );
    expect(state.log).toHaveLength(LOG_LENGTH);
    expect(state.log.every((line) => /^Agent (sold|bought) \d at \d+\.\d\.$/.test(line.text))).toBe(true);
    expect(new Set(state.log.map((line) => line.id)).size).toBe(LOG_LENGTH);
    // Fills from the clock are not announced one by one.
    expect(state.notice).toBeNull();
  });
});

describe('controls', () => {
  it('requotes at once when the skew changes', () => {
    const long = panelReducer(initPanel(false), { type: 'order', side: 'sell', text: '5' });
    expect(long.sim.inventory).toBe(5);
    const flat = panelReducer(long, { type: 'skew', value: 0 });
    expect(flat.sim.agentBid?.price).toBe(999);
    const steep = panelReducer(long, { type: 'skew', value: 1 });
    expect(steep.sim.agentBid?.price).toBe(994);
    expect(steep.sim.step).toBe(long.sim.step);
  });

  it('keeps the skew and the toxic share in range', () => {
    expect(panelReducer(initPanel(false), { type: 'skew', value: 7 }).skew).toBe(1);
    expect(panelReducer(initPanel(false), { type: 'skew', value: -1 }).skew).toBe(0);
    expect(panelReducer(initPanel(false), { type: 'toxic', value: 0.25 }).toxic).toBe(0.25);
  });

  it('fires a news jump and announces it', () => {
    const state = panelReducer(initPanel(false), { type: 'news' });
    const jump = state.sim.mid - 1000;
    expect(Math.abs(jump)).toBeGreaterThanOrEqual(5);
    expect(state.log.at(-2)?.text).toMatch(/^News jump: mid (up|down) \d+ ticks to \d+\.\d\.$/);
    expect(lastLine(state)).toMatch(jump > 0 ? /^Agent sold 5 at 100\.1\.$/ : /^Agent bought 5 at 99\.9\.$/);
    expect(state.notice?.text).toContain('News jump');
    expect(state.notice?.text).toContain('Agent');
  });

  it('resets to the same seed and keeps the settings', () => {
    const busy = play(initPanel(true), [
      { type: 'skew', value: 0.2 },
      { type: 'toxic', value: 0.1 },
      { type: 'speed', value: 4 },
      ...Array.from({ length: 50 }, (): PanelAction => ({ type: 'tick' })),
      { type: 'order', side: 'buy', text: '10000' },
    ]);
    const reset = panelReducer(busy, { type: 'reset' });
    expect(reset.sim).toEqual(createSim(DEFAULT_SEED, { skew: 0.2, toxic: 0.1 }));
    expect(reset).toMatchObject({ running: false, banner: null, skew: 0.2, toxic: 0.1, speed: 4 });
    expect(reset.log.map((line) => line.text)).toEqual(['Reset to seed 42.']);

    // The same seed gives the same path again.
    const replay = (start: PanelState) => play(start, Array.from({ length: 30 }, (): PanelAction => ({ type: 'step' })));
    expect(replay(reset).sim).toEqual(replay(panelReducer(replay(reset), { type: 'reset' })).sim);
  });
});

describe('manual orders', () => {
  it('fills a valid order and logs both sides of it', () => {
    const state = panelReducer(initPanel(false), { type: 'order', side: 'buy', text: '3' });
    expect(state.sim.inventory).toBe(-3);
    expect(state.log.map((line) => line.text).slice(-2)).toEqual([
      'You bought 3. Average price 100.10.',
      'Agent sold 3 at 100.1.',
    ]);
    expect(state.notice?.text).toBe('You bought 3. Average price 100.10.');
  });

  it('reports a partial fill', () => {
    const first = panelReducer(initPanel(false), { type: 'order', side: 'sell', text: '100' });
    const second = panelReducer(first, { type: 'order', side: 'sell', text: '100' });
    expect(second.notice?.text).toMatch(/^You sold \d+ of 100\. Average price \d+\.\d\d\.$/);
    const third = panelReducer(panelReducer(second, { type: 'skew', value: 1 }), { type: 'order', side: 'sell', text: '100' });
    expect(third.notice?.text).toMatch(/^(You sold \d+ of 100\.|No depth on that side\.)/);
  });

  it('rejects a size that is not a whole number from 1 to 100', () => {
    const start = initPanel(false);
    for (const text of ['', '0', 'abc', '2.5']) {
      const state = panelReducer(start, { type: 'order', side: 'buy', text });
      expect(lastLine(state)).toBe('Order rejected. Enter a whole number from 1 to 100.');
      expect(state.sim).toBe(start.sim);
    }
  });

  it('rejects a size over the limit without tripping the kill switch', () => {
    const start = initPanel(true);
    for (const text of ['101', '9999']) {
      const state = panelReducer(start, { type: 'order', side: 'sell', text });
      expect(lastLine(state)).toBe('Order rejected. The size limit is 100.');
      expect(state.notice?.text).toBe('Order rejected. The size limit is 100.');
      expect(state.sim).toBe(start.sim);
      expect(state.banner).toBeNull();
      expect(state.running).toBe(true);
    }
  });
});

describe('fat finger', () => {
  const tripped = panelReducer(initPanel(true), { type: 'order', side: 'buy', text: '10000' });

  it('trips the kill switch at 10,000', () => {
    expect(tripped.banner).toBe(
      'RISK DESK: order rejected. Size 10,000 is over the limit of 100. Kill switch tripped. Agent quotes pulled.',
    );
    expect(lastLine(tripped)).toBe('Order rejected by the risk desk.');
    expect(tripped.running).toBe(false);
    expect(tripped.sim.halted).toBe(true);
    expect(tripped.sim.agentBid).toBeNull();
    expect(tripped.sim.agentAsk).toBeNull();
    expect(tripped.sim.inventory).toBe(0);
    expect(tripped.sim.tradeCount).toBe(0);
  });

  it('shows the size that was sent', () => {
    const bigger = panelReducer(initPanel(false), { type: 'order', side: 'sell', text: '2,500,000' });
    expect(bigger.banner).toContain('Size 2,500,000 is over the limit of 100.');
  });

  it('rejects orders and keeps quotes pulled until the switch is reset', () => {
    const order = panelReducer(tripped, { type: 'order', side: 'buy', text: '5' });
    expect(lastLine(order)).toBe('Order rejected by the risk desk.');
    expect(order.sim).toBe(tripped.sim);

    const stepped = play(tripped, [{ type: 'step' }, { type: 'step' }, { type: 'skew', value: 0.9 }, { type: 'news' }]);
    expect(stepped.sim.agentBid).toBeNull();
    expect(stepped.sim.fills).toBe(0);
    expect(stepped.banner).toBe(tripped.banner);
  });

  it('is undone by the reset button', () => {
    const cleared = panelReducer(tripped, { type: 'reset-kill' });
    expect(cleared.banner).toBeNull();
    expect(cleared.sim.halted).toBe(false);
    expect(cleared.sim.agentBid).not.toBeNull();
    expect(cleared.sim.agentAsk).not.toBeNull();
    expect(lastLine(cleared)).toBe('Kill switch reset. Agent quoting again.');
    expect(panelReducer(cleared, { type: 'reset-kill' })).toBe(cleared);
  });
});

describe('summary for screen readers', () => {
  it('describes a fresh panel', () => {
    expect(summarise(initPanel(false))).toBe(
      'Paused. Mid 100.0. Agent quotes: bid 5 at 99.9, ask 5 at 100.1. Inventory 0. Toy P&L 0 ticks. Spread 2 ticks. 0 fills.',
    );
  });

  it('describes inventory, profit and the running state', () => {
    const state = panelReducer(initPanel(true), { type: 'order', side: 'buy', text: '3' });
    const text = summarise(state);
    expect(text).toContain('Running.');
    expect(text).toContain('Inventory −3.');
    expect(text).toContain('Toy P&L up 3 ticks.');
    expect(text).toContain('1 fill.');
  });

  it('describes a tripped kill switch', () => {
    const state = panelReducer(initPanel(true), { type: 'order', side: 'buy', text: '10000' });
    expect(summarise(state)).toMatch(/^Kill switch tripped\. Paused\. Mid 100\.0\. The agent has no quotes\./);
  });
});
