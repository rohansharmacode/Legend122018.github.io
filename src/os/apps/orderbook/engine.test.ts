import { describe, expect, it } from 'vitest';
import {
  INVENTORY_LIMIT,
  LEVELS,
  MAX_DEPTH,
  QUOTE_SIZE,
  START_MID,
  createSim,
  formatPrice,
  ladder,
  manualOrder,
  newsJump,
  pnl,
  quotePrices,
  setHalted,
  spread,
  step,
  type SimParams,
  type SimState,
} from './engine';

const calm: SimParams = { skew: 0.5, toxic: 0 };

function run(seed: number, params: SimParams, steps: number): SimState {
  let state = createSim(seed, params);
  for (let i = 0; i < steps; i += 1) {
    state = step(state, params);
  }
  return state;
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

describe('determinism', () => {
  it('gives the same path for the same seed and inputs', () => {
    expect(run(42, calm, 500)).toEqual(run(42, calm, 500));
  });

  it('gives a different path for a different seed', () => {
    expect(run(42, calm, 200)).not.toEqual(run(43, calm, 200));
  });

  it('does not change the state it is given', () => {
    const start = deepFreeze(createSim(7, calm));
    const next = step(start, calm);
    expect(next).not.toBe(start);
    expect(next.step).toBe(1);
    expect(() => newsJump(start, calm)).not.toThrow();
    expect(() => manualOrder(start, 'buy', 50, calm)).not.toThrow();
    expect(() => setHalted(start, true, calm)).not.toThrow();
    expect(start.step).toBe(0);
  });
});

describe('the book', () => {
  it('starts with eight levels a side around the mid and the agent one tick each side', () => {
    const state = createSim();
    expect(state.mid).toBe(START_MID);
    expect(state.bids.map((level) => level.price)).toEqual([999, 998, 997, 996, 995, 994, 993, 992]);
    expect(state.asks.map((level) => level.price)).toEqual([1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008]);
    expect(state.agentBid).toEqual({ price: 999, size: QUOTE_SIZE });
    expect(state.agentAsk).toEqual({ price: 1001, size: QUOTE_SIZE });
    expect(spread(state)).toBe(2);
    expect(pnl(state)).toBe(0);
  });

  it('keeps its shape, its limits and its accounts over a long run', () => {
    for (const params of [calm, { skew: 0, toxic: 0.25 }, { skew: 1, toxic: 0.1 }]) {
      let state = createSim(11, params);
      let inventory = 0;
      let cash = 0;
      for (let i = 0; i < 1500; i += 1) {
        const before = state.tradeCount;
        state = i % 97 === 96 ? newsJump(state, params) : step(state, params);
        for (const trade of state.tape.filter((item) => item.id > before && item.agent)) {
          const sign = trade.side === 'buy' ? -1 : 1;
          inventory += sign * trade.size;
          cash -= sign * trade.size * trade.price;
        }

        expect(state.bids).toHaveLength(LEVELS);
        expect(state.asks).toHaveLength(LEVELS);
        state.bids.forEach((level, index) => {
          expect(level.price).toBe(state.mid - 1 - index);
          expect(level.size).toBeGreaterThanOrEqual(0);
          expect(level.size).toBeLessThanOrEqual(MAX_DEPTH);
        });
        state.asks.forEach((level, index) => {
          expect(level.price).toBe(state.mid + 1 + index);
          expect(level.size).toBeGreaterThanOrEqual(0);
          expect(level.size).toBeLessThanOrEqual(MAX_DEPTH);
        });

        // The agent never crosses the mid and never leaves the ladder.
        if (state.agentBid) {
          expect(state.agentBid.price).toBeLessThan(state.mid);
          expect(state.agentBid.price).toBeGreaterThanOrEqual(state.mid - LEVELS);
          expect(state.agentBid.size).toBeGreaterThan(0);
        }
        if (state.agentAsk) {
          expect(state.agentAsk.price).toBeGreaterThan(state.mid);
          expect(state.agentAsk.price).toBeLessThanOrEqual(state.mid + LEVELS);
          expect(state.agentAsk.size).toBeGreaterThan(0);
        }

        expect(Math.abs(state.inventory)).toBeLessThanOrEqual(INVENTORY_LIMIT);
        expect(state.inventory).toBe(inventory);
        expect(state.cash).toBe(cash);
        expect(pnl(state)).toBe(cash + inventory * state.mid);
      }
      expect(state.fills).toBeGreaterThan(100);
    }
  });

  it('lays the ladder out from the highest price to the lowest', () => {
    const state = createSim();
    const rows = ladder(state);
    expect(rows).toHaveLength(2 * LEVELS + 1);
    expect(rows[0]?.price).toBe(START_MID + LEVELS);
    expect(rows.at(-1)?.price).toBe(START_MID - LEVELS);
    expect(rows.filter((row) => row.isMid).map((row) => row.price)).toEqual([START_MID]);
    expect(rows.find((row) => row.price === 1001)).toMatchObject({ agentAsk: QUOTE_SIZE, agentBid: 0, bid: 0 });
    expect(rows.find((row) => row.price === 999)).toMatchObject({ agentBid: QUOTE_SIZE, agentAsk: 0, ask: 0 });
    expect(rows.every((row) => (row.price > START_MID ? row.bid === 0 : row.ask === 0))).toBe(true);
  });

  it('formats ticks as prices', () => {
    expect(formatPrice(1000)).toBe('100.0');
    expect(formatPrice(1003)).toBe('100.3');
    expect(formatPrice(999)).toBe('99.9');
  });
});

describe('the quoting agent', () => {
  it('quotes one tick each side of the mid when it is flat', () => {
    expect(quotePrices(1000, 0, 0.5)).toEqual({ bid: 999, ask: 1001 });
  });

  it('ignores inventory when the skew is zero', () => {
    expect(quotePrices(1000, 15, 0)).toEqual({ bid: 999, ask: 1001 });
    expect(quotePrices(1000, -15, 0)).toEqual({ bid: 999, ask: 1001 });
  });

  it('moves its bid away when it is long and its ask away when it is short', () => {
    expect(quotePrices(1000, 6, 0.5)).toEqual({ bid: 996, ask: 1001 });
    expect(quotePrices(1000, -6, 0.5)).toEqual({ bid: 999, ask: 1004 });
  });

  it('treats long and short inventory alike', () => {
    for (let inventory = 1; inventory <= INVENTORY_LIMIT; inventory += 1) {
      for (const skew of [0.1, 0.3, 0.5, 0.7, 1]) {
        const long = quotePrices(1000, inventory, skew);
        const short = quotePrices(1000, -inventory, skew);
        expect(1000 - long.bid).toBe(short.ask - 1000);
        expect(long.ask - 1000).toBe(1000 - short.bid);
      }
    }
  });

  it('keeps both quotes on the ladder at any inventory', () => {
    expect(quotePrices(1000, 20, 1)).toEqual({ bid: 1000 - LEVELS, ask: 1001 });
    expect(quotePrices(1000, -20, 1)).toEqual({ bid: 999, ask: 1000 + LEVELS });
  });

  it('stops quoting a side at the inventory limit', () => {
    const base = createSim(42, calm);
    const long = setHalted({ ...base, inventory: INVENTORY_LIMIT }, false, calm);
    expect(long.agentBid).toBeNull();
    expect(long.agentAsk?.size).toBe(QUOTE_SIZE);

    const short = setHalted({ ...base, inventory: -INVENTORY_LIMIT }, false, calm);
    expect(short.agentAsk).toBeNull();
    expect(short.agentBid?.size).toBe(QUOTE_SIZE);

    const nearly = setHalted({ ...base, inventory: INVENTORY_LIMIT - 2 }, false, calm);
    expect(nearly.agentBid?.size).toBe(2);
  });

  it('holds less inventory with a skew than without one', () => {
    const meanAbsInventory = (skew: number) => {
      let total = 0;
      for (let seed = 1; seed <= 5; seed += 1) {
        const params = { skew, toxic: 0 };
        let state = createSim(seed, params);
        for (let i = 0; i < 1000; i += 1) {
          state = step(state, params);
          total += Math.abs(state.inventory);
        }
      }
      return total / 5000;
    };
    expect(meanAbsInventory(1)).toBeLessThan(meanAbsInventory(0) / 2);
  });

  it('pulls its quotes while halted and posts them again afterwards', () => {
    let state = setHalted(createSim(42, calm), true, calm);
    expect(state.agentBid).toBeNull();
    expect(state.agentAsk).toBeNull();
    for (let i = 0; i < 50; i += 1) {
      state = step(state, calm);
    }
    expect(state.fills).toBe(0);
    expect(state.agentBid).toBeNull();
    state = setHalted(state, false, calm);
    expect(state.agentBid).not.toBeNull();
    expect(state.agentAsk).not.toBeNull();
  });
});

describe('fills', () => {
  it('fills the agent first at its price, then the resting depth', () => {
    const start = createSim(42, calm);
    const small = manualOrder(start, 'buy', 3, calm);
    expect(small.filled).toBe(3);
    expect(small.average).toBe(1001);
    expect(small.state.inventory).toBe(-3);
    expect(small.state.cash).toBe(3 * 1001);
    expect(small.state.fills).toBe(1);
    expect(small.state.tape.at(-1)).toMatchObject({ side: 'buy', price: 1001, size: 3, agent: true, source: 'you' });
    expect(pnl(small.state)).toBe(3);

    const bestAsk = start.asks[0]?.size ?? 0;
    const large = manualOrder(start, 'buy', QUOTE_SIZE + 2, calm);
    expect(large.filled).toBe(QUOTE_SIZE + 2);
    expect(large.state.inventory).toBe(-QUOTE_SIZE);
    expect(large.state.asks[0]?.size).toBe(bestAsk - 2);
    expect(large.state.tape.map((trade) => trade.agent)).toEqual([true, false]);
  });

  it('buys from the agent on a sell order', () => {
    const result = manualOrder(createSim(42, calm), 'sell', 4, calm);
    expect(result.state.inventory).toBe(4);
    expect(result.state.cash).toBe(-4 * 999);
    expect(pnl(result.state)).toBe(4);
  });

  it('walks up the levels and reports what found no depth', () => {
    const start = createSim(42, calm);
    const depth = start.asks.reduce((sum, level) => sum + level.size, 0) + QUOTE_SIZE;
    const sweep = manualOrder(start, 'buy', depth + 10, calm);
    expect(sweep.filled).toBe(depth);
    expect(sweep.state.asks.every((level) => level.size === 0)).toBe(true);
    expect(sweep.average).toBeGreaterThan(1001);

    const nothing = manualOrder({ ...sweep.state, halted: true, agentAsk: null }, 'buy', 5, calm);
    expect(nothing.filled).toBe(0);
    expect(nothing.average).toBe(0);
  });
});

describe('toxic flow', () => {
  it('moves the mid one tick at most per step when it is off', () => {
    let state = createSim(3, calm);
    for (let i = 0; i < 500; i += 1) {
      const next = step(state, calm);
      expect(Math.abs(next.mid - state.mid)).toBeLessThanOrEqual(1);
      state = next;
    }
  });

  it('moves the mid in favour of every order when it is fully on', () => {
    const params = { skew: 0.5, toxic: 1 };
    let state = createSim(3, params);
    let informed = 0;
    for (let i = 0; i < 300; i += 1) {
      const before = state.tradeCount;
      const next = step(state, params);
      const order = next.tape.filter((trade) => trade.id > before && trade.step === next.step).at(-1);
      if (order && Math.abs(next.pendingMove) === 2) {
        informed += 1;
        expect(Math.sign(next.pendingMove)).toBe(order.side === 'buy' ? 1 : -1);
        expect(step(next, params).mid).toBe(next.mid + next.pendingMove);
      }
      state = next;
    }
    expect(informed).toBeGreaterThan(100);
  });

  it('costs the agent money', () => {
    const total = (toxic: number) => {
      let sum = 0;
      for (let seed = 1; seed <= 5; seed += 1) {
        sum += pnl(run(seed, { skew: 0.5, toxic }, 1000));
      }
      return sum;
    };
    expect(total(0.25)).toBeLessThan(total(0.1));
    expect(total(0.1)).toBeLessThan(total(0));
  });
});

describe('news jump', () => {
  it('jumps the mid 5 to 15 ticks and fills the stale quote at its old price', () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const start = createSim(seed, calm);
      const after = newsJump(start, calm);
      const jump = after.mid - start.mid;
      expect(after.lastJump).toBe(jump);
      expect(Math.abs(jump)).toBeGreaterThanOrEqual(5);
      expect(Math.abs(jump)).toBeLessThanOrEqual(15);

      const fill = after.tape.at(-1);
      expect(after.fills).toBe(1);
      expect(fill).toMatchObject({ agent: true, source: 'news', size: QUOTE_SIZE });
      if (jump > 0) {
        expect(fill).toMatchObject({ side: 'buy', price: 1001 });
        expect(after.inventory).toBe(-QUOTE_SIZE);
      } else {
        expect(fill).toMatchObject({ side: 'sell', price: 999 });
        expect(after.inventory).toBe(QUOTE_SIZE);
      }
      // The agent lost the jump, less its one tick of edge, on every unit.
      expect(pnl(after)).toBe(-QUOTE_SIZE * (Math.abs(jump) - 1));
      // Fresh quotes sit round the new mid.
      expect(after.agentBid?.price).toBeLessThan(after.mid);
      expect(after.agentAsk?.price).toBeGreaterThan(after.mid);
    }
  });

  it('moves the price but fills nothing while the agent is halted', () => {
    const halted = setHalted(createSim(42, calm), true, calm);
    const after = newsJump(halted, calm);
    expect(after.mid).not.toBe(halted.mid);
    expect(after.fills).toBe(0);
    expect(after.agentBid).toBeNull();
  });
});
