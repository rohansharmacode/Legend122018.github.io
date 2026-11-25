/*
 * Toy market-making engine. Pure TypeScript, no DOM, no clock, no Math.random.
 *
 * This is a toy model, not the owner's simulator. It has one instrument, eight price
 * levels a side, a mid price on a seeded random walk, random market orders and resting
 * depth that refills. One agent quotes a bid and an ask around a reservation price:
 *
 *   reservation = mid - skew x inventory
 *
 * Every function takes a state and returns a new one. The random generator lives in the
 * state, so the same seed and the same inputs always give the same path.
 *
 * Prices are whole ticks. One tick is 0.1, so 1000 ticks reads as 100.0.
 * Toy simplifications: the agent is first in the queue at its price, it never quotes
 * inside the resting spread, there is no latency and there are no fees.
 */

export const LEVELS = 8;
export const QUOTE_SIZE = 5;
export const INVENTORY_LIMIT = 20;
export const START_MID = 1000;
export const DEFAULT_SEED = 42;
export const TAPE_LENGTH = 20;

/** Chance per step that the mid moves one tick up, and the same for one tick down. */
const MOVE_CHANCE = 0.15;
/** Chance per step that a market order arrives. */
const ARRIVAL_CHANCE = 0.7;
const MAX_FLOW_SIZE = 8;
export const MAX_DEPTH = 40;
/** An informed order is followed by a mid move of this many ticks in its favour. */
const INFORMED_MOVE = 2;
const NEWS_MIN = 5;
const NEWS_MAX = 15;

/** The side of the order that crosses the spread. */
export type Side = 'buy' | 'sell';

export type TradeSource = 'flow' | 'you' | 'news';

export interface Level {
  price: number;
  size: number;
}

export interface Trade {
  id: number;
  step: number;
  /** Side of the taker. When the agent is the maker, a "buy" means the agent sold. */
  side: Side;
  price: number;
  size: number;
  /** True when the agent's quote was the resting side. */
  agent: boolean;
  source: TradeSource;
}

export interface SimParams {
  /** Inventory skew, 0 to 1. */
  skew: number;
  /** Share of market orders that arrive just before the mid moves their way, 0 to 1. */
  toxic: number;
}

export interface SimState {
  seed: number;
  /** State of the random generator. */
  rng: number;
  step: number;
  mid: number;
  /** The mid move for the next step. It is drawn one step early so informed orders can see it. */
  pendingMove: number;
  /** Resting depth that is not the agent's. Best price first, LEVELS entries a side. */
  bids: Level[];
  asks: Level[];
  agentBid: Level | null;
  agentAsk: Level | null;
  /** True after the kill switch trips. The agent does not quote while it is set. */
  halted: boolean;
  inventory: number;
  cash: number;
  /** Count of trades where the agent was the maker. */
  fills: number;
  /** Count of all trades so far. Also the id of the newest trade. */
  tradeCount: number;
  /** Size and direction of the last news jump, in ticks. Zero when there was none. */
  lastJump: number;
  /** Most recent trades, newest last. */
  tape: Trade[];
}

/** Advance the generator (mulberry32) and return a number from 0 up to, not including, 1. */
function rand(s: SimState): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** A whole number from lo to hi, both included. */
function randInt(s: SimState, lo: number, hi: number): number {
  return lo + Math.floor(rand(s) * (hi - lo + 1));
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}

function clone(state: SimState): SimState {
  return {
    ...state,
    bids: state.bids.map((level) => ({ ...level })),
    asks: state.asks.map((level) => ({ ...level })),
    agentBid: state.agentBid ? { ...state.agentBid } : null,
    agentAsk: state.agentAsk ? { ...state.agentAsk } : null,
    tape: state.tape.slice(),
  };
}

/** Depth the book drifts towards at a level. Index 0 is the level next to the mid. */
function targetDepth(index: number): number {
  return 6 + 3 * index;
}

function freshDepth(s: SimState, index: number): number {
  return targetDepth(index) + randInt(s, -3, 3);
}

/**
 * Rebuild both sides around the current mid. Depth that is still on the right side of
 * the mid keeps its size. Depth on the wrong side is cancelled. New levels are seeded.
 */
function recentre(s: SimState): void {
  const oldBids = new Map(s.bids.map((level) => [level.price, level.size]));
  const oldAsks = new Map(s.asks.map((level) => [level.price, level.size]));
  const bids: Level[] = [];
  const asks: Level[] = [];
  for (let i = 0; i < LEVELS; i += 1) {
    const bidPrice = s.mid - 1 - i;
    bids.push({ price: bidPrice, size: oldBids.get(bidPrice) ?? freshDepth(s, i) });
    const askPrice = s.mid + 1 + i;
    asks.push({ price: askPrice, size: oldAsks.get(askPrice) ?? freshDepth(s, i) });
  }
  s.bids = bids;
  s.asks = asks;
}

function record(s: SimState, side: Side, price: number, size: number, agent: boolean, source: TradeSource): void {
  s.tradeCount += 1;
  s.tape.push({ id: s.tradeCount, step: s.step, side, price, size, agent, source });
  if (s.tape.length > TAPE_LENGTH) {
    s.tape.splice(0, s.tape.length - TAPE_LENGTH);
  }
  if (agent) {
    s.fills += 1;
    if (side === 'buy') {
      s.inventory -= size;
      s.cash += price * size;
    } else {
      s.inventory += size;
      s.cash -= price * size;
    }
  }
}

/** Fill any agent quote that the mid has moved through. The agent trades at its stale price. */
function pickOff(s: SimState, source: TradeSource): void {
  if (s.agentAsk && s.agentAsk.price < s.mid) {
    record(s, 'buy', s.agentAsk.price, s.agentAsk.size, true, source);
    s.agentAsk = null;
  }
  if (s.agentBid && s.agentBid.price > s.mid) {
    record(s, 'sell', s.agentBid.price, s.agentBid.size, true, source);
    s.agentBid = null;
  }
}

/** Run a market order through the book. Returns the size that found no depth. */
function execute(s: SimState, side: Side, size: number, source: TradeSource): number {
  const levels = side === 'buy' ? s.asks : s.bids;
  let remaining = size;
  let index = 0;
  while (remaining > 0) {
    while (index < levels.length && (levels[index]?.size ?? 0) === 0) {
      index += 1;
    }
    const level = levels[index];
    const quote = side === 'buy' ? s.agentAsk : s.agentBid;
    const agentIsBest =
      quote !== null &&
      (level === undefined || (side === 'buy' ? quote.price <= level.price : quote.price >= level.price));
    if (quote !== null && agentIsBest) {
      const take = Math.min(remaining, quote.size);
      record(s, side, quote.price, take, true, source);
      remaining -= take;
      quote.size -= take;
      if (quote.size === 0) {
        if (side === 'buy') {
          s.agentAsk = null;
        } else {
          s.agentBid = null;
        }
      }
    } else if (level !== undefined) {
      const take = Math.min(remaining, level.size);
      record(s, side, level.price, take, false, source);
      remaining -= take;
      level.size -= take;
    } else {
      break;
    }
  }
  return remaining;
}

/** Random limit orders and cancels. Each touched level drifts towards its target depth. */
function refill(s: SimState): void {
  for (const levels of [s.bids, s.asks]) {
    for (let n = 0; n < 2; n += 1) {
      const index = randInt(s, 0, LEVELS - 1);
      const level = levels[index];
      const noise = randInt(s, -2, 2);
      const pull = randInt(s, 0, 4);
      if (level) {
        const direction = Math.sign(targetDepth(index) - level.size);
        level.size = clamp(level.size + direction * pull + noise, 1, MAX_DEPTH);
      }
    }
  }
}

/** The agent's two prices for a mid, an inventory and a skew. Pure, exported for tests. */
export function quotePrices(mid: number, inventory: number, skew: number): { bid: number; ask: number } {
  const tenths = Math.round(clamp(skew, 0, 1) * 10);
  const offset = (-tenths * inventory) / 10;
  // Round half away from zero, so long and short inventories are treated alike.
  const reservation = mid + Math.sign(offset) * Math.round(Math.abs(offset));
  return {
    // Join the best resting price at most, never quote inside it, and stay on the ladder.
    bid: clamp(reservation - 1, mid - LEVELS, mid - 1),
    ask: clamp(reservation + 1, mid + 1, mid + LEVELS),
  };
}

/** Cancel the agent's quotes and post new ones. A side at the inventory limit gets no quote. */
function requote(s: SimState, skew: number): void {
  s.agentBid = null;
  s.agentAsk = null;
  if (s.halted) {
    return;
  }
  const prices = quotePrices(s.mid, s.inventory, skew);
  const bidSize = Math.min(QUOTE_SIZE, INVENTORY_LIMIT - s.inventory);
  const askSize = Math.min(QUOTE_SIZE, INVENTORY_LIMIT + s.inventory);
  if (bidSize > 0) {
    s.agentBid = { price: prices.bid, size: bidSize };
  }
  if (askSize > 0) {
    s.agentAsk = { price: prices.ask, size: askSize };
  }
}

function drawMove(s: SimState): number {
  const u = rand(s);
  if (u < MOVE_CHANCE) {
    return -1;
  }
  return u < 2 * MOVE_CHANCE ? 1 : 0;
}

export function createSim(seed: number = DEFAULT_SEED, params: SimParams = { skew: 0.5, toxic: 0 }): SimState {
  const s: SimState = {
    seed,
    rng: seed | 0,
    step: 0,
    mid: START_MID,
    pendingMove: 0,
    bids: [],
    asks: [],
    agentBid: null,
    agentAsk: null,
    halted: false,
    inventory: 0,
    cash: 0,
    fills: 0,
    tradeCount: 0,
    lastJump: 0,
    tape: [],
  };
  recentre(s);
  s.pendingMove = drawMove(s);
  requote(s, params.skew);
  return s;
}

/** One tick of the clock: the mid moves, stale quotes fill, an order may arrive, the agent requotes. */
export function step(state: SimState, params: SimParams): SimState {
  const s = clone(state);
  s.step += 1;
  s.lastJump = 0;

  if (s.pendingMove !== 0) {
    s.mid += s.pendingMove;
    pickOff(s, 'flow');
    recentre(s);
  }

  let nextMove = drawMove(s);
  if (rand(s) < ARRIVAL_CHANCE) {
    let side: Side = rand(s) < 0.5 ? 'buy' : 'sell';
    const size = randInt(s, 1, MAX_FLOW_SIZE);
    if (rand(s) < params.toxic) {
      // An informed order: the mid will move its way on the next step.
      const direction = nextMove !== 0 ? nextMove : side === 'buy' ? 1 : -1;
      side = direction > 0 ? 'buy' : 'sell';
      nextMove = direction * INFORMED_MOVE;
    }
    execute(s, side, size, 'flow');
  }

  refill(s);
  requote(s, params.skew);
  s.pendingMove = nextMove;
  return s;
}

/** A news event: the mid jumps 5 to 15 ticks, and the agent's quote on the wrong side fills. */
export function newsJump(state: SimState, params: SimParams): SimState {
  const s = clone(state);
  const direction = rand(s) < 0.5 ? -1 : 1;
  const jump = direction * randInt(s, NEWS_MIN, NEWS_MAX);
  s.mid += jump;
  s.lastJump = jump;
  pickOff(s, 'news');
  recentre(s);
  requote(s, params.skew);
  return s;
}

/** A market order from the visitor. The agent requotes afterwards. */
export function manualOrder(
  state: SimState,
  side: Side,
  size: number,
  params: SimParams,
): { state: SimState; filled: number; average: number } {
  const s = clone(state);
  s.lastJump = 0;
  const before = s.tradeCount;
  const filled = size - execute(s, side, size, 'you');
  const own = s.tape.filter((trade) => trade.id > before);
  const paid = own.reduce((sum, trade) => sum + trade.price * trade.size, 0);
  requote(s, params.skew);
  return { state: s, filled, average: filled > 0 ? paid / filled : 0 };
}

/** Trip or clear the kill switch. Tripping pulls the agent's quotes. */
export function setHalted(state: SimState, halted: boolean, params: SimParams): SimState {
  const s = clone(state);
  s.halted = halted;
  requote(s, params.skew);
  return s;
}

/** Post fresh quotes without moving the clock. Used when the skew changes while paused. */
export function refreshQuotes(state: SimState, params: SimParams): SimState {
  const s = clone(state);
  requote(s, params.skew);
  return s;
}

/**
 * Mark-to-market profit and loss, in ticks times units. The panel reads it as ticks,
 * the desk habit: one tick earned on one unit is one tick of profit.
 */
export function pnl(state: SimState): number {
  return state.cash + state.inventory * state.mid;
}

function bestBid(state: SimState): number | null {
  const resting = state.bids.find((level) => level.size > 0)?.price ?? null;
  const agent = state.agentBid?.price ?? null;
  if (resting === null || agent === null) {
    return resting ?? agent;
  }
  return Math.max(resting, agent);
}

function bestAsk(state: SimState): number | null {
  const resting = state.asks.find((level) => level.size > 0)?.price ?? null;
  const agent = state.agentAsk?.price ?? null;
  if (resting === null || agent === null) {
    return resting ?? agent;
  }
  return Math.min(resting, agent);
}

/** Best ask minus best bid, in ticks. Null when a side is empty. */
export function spread(state: SimState): number | null {
  const bid = bestBid(state);
  const ask = bestAsk(state);
  return bid === null || ask === null ? null : ask - bid;
}

export interface LadderRow {
  price: number;
  isMid: boolean;
  /** Resting depth that is not the agent's. */
  bid: number;
  ask: number;
  /** Size of the agent's quote at this price. Zero when it has none here. */
  agentBid: number;
  agentAsk: number;
}

/** The depth ladder, highest price first. One row per price from mid + 8 down to mid - 8. */
export function ladder(state: SimState): LadderRow[] {
  const bids = new Map(state.bids.map((level) => [level.price, level.size]));
  const asks = new Map(state.asks.map((level) => [level.price, level.size]));
  const rows: LadderRow[] = [];
  for (let price = state.mid + LEVELS; price >= state.mid - LEVELS; price -= 1) {
    rows.push({
      price,
      isMid: price === state.mid,
      bid: bids.get(price) ?? 0,
      ask: asks.get(price) ?? 0,
      agentBid: state.agentBid?.price === price ? state.agentBid.size : 0,
      agentAsk: state.agentAsk?.price === price ? state.agentAsk.size : 0,
    });
  }
  return rows;
}

/** A price in ticks as text: 1003 reads as "100.3". */
export function formatPrice(ticks: number): string {
  return (ticks / 10).toFixed(1);
}
