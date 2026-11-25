/*
 * State of the Market Maker panel: the toy engine plus the controls, the fill log,
 * the kill switch banner and the text for screen readers. A pure reducer, no DOM.
 */
import {
  DEFAULT_SEED,
  createSim,
  formatPrice,
  manualOrder,
  newsJump,
  pnl,
  refreshQuotes,
  setHalted,
  spread,
  step,
  type Side,
  type SimParams,
  type SimState,
} from './engine';

export const ORDER_LIMIT = 100;
/** A manual order of this size or more trips the kill switch. */
export const FAT_FINGER_SIZE = 10_000;
export const LOG_LENGTH = 50;
export const SPEEDS = [1, 4] as const;
export const TOXIC_SHARES = [0, 0.1, 0.25] as const;

export type Speed = (typeof SPEEDS)[number];

export interface LogLine {
  id: number;
  text: string;
}

export interface PanelState {
  sim: SimState;
  running: boolean;
  speed: Speed;
  skew: number;
  toxic: number;
  /** Kill switch banner. Null when the switch is not tripped. */
  banner: string | null;
  log: LogLine[];
  logCount: number;
  /** Result of the visitor's last action, for one polite announcement. */
  notice: LogLine | null;
}

export type PanelAction =
  | { type: 'tick' }
  | { type: 'step' }
  | { type: 'toggle' }
  | { type: 'away' }
  | { type: 'reset' }
  | { type: 'speed'; value: Speed }
  | { type: 'skew'; value: number }
  | { type: 'toxic'; value: number }
  | { type: 'news' }
  | { type: 'order'; side: Side; text: string }
  | { type: 'reset-kill' };

const MINUS = '−';

/** A number with its sign always shown: "+3", "0", and a true minus for negatives. */
export function signed(value: number): string {
  if (value > 0) {
    return `+${value}`;
  }
  return value < 0 ? `${MINUS}${Math.abs(value)}` : '0';
}

export function ticks(count: number): string {
  return `${count} ${Math.abs(count) === 1 ? 'tick' : 'ticks'}`;
}

/** Read the order size field. Whole numbers only, commas allowed. Null when it is not a size. */
export function parseOrderSize(text: string): number | null {
  const digits = text.trim().replace(/,/g, '');
  if (!/^\d{1,15}$/.test(digits)) {
    return null;
  }
  const size = Number(digits);
  return size >= 1 ? size : null;
}

function params(state: PanelState): SimParams {
  return { skew: state.skew, toxic: state.toxic };
}

function withLines(state: PanelState, lines: string[], announce = false): PanelState {
  if (lines.length === 0) {
    return state;
  }
  let logCount = state.logCount;
  const added = lines.map((text) => {
    logCount += 1;
    return { id: logCount, text };
  });
  return {
    ...state,
    log: [...state.log, ...added].slice(-LOG_LENGTH),
    logCount,
    notice: announce ? { id: logCount, text: lines.join(' ') } : state.notice,
  };
}

/** One line per trade the agent took part in since the earlier state. */
function agentLines(before: SimState, after: SimState): string[] {
  return after.tape
    .filter((trade) => trade.agent && trade.id > before.tradeCount)
    .map(
      (trade) =>
        `Agent ${trade.side === 'buy' ? 'sold' : 'bought'} ${trade.size} at ${formatPrice(trade.price)}.`,
    );
}

function advance(state: PanelState): PanelState {
  const sim = step(state.sim, params(state));
  return withLines({ ...state, sim }, agentLines(state.sim, sim));
}

function placeOrder(state: PanelState, side: Side, text: string): PanelState {
  const size = parseOrderSize(text);
  if (size === null) {
    return withLines(state, [`Order rejected. Enter a whole number from 1 to ${ORDER_LIMIT}.`], true);
  }
  if (size >= FAT_FINGER_SIZE) {
    const sim = setHalted(state.sim, true, params(state));
    const banner = `RISK DESK: order rejected. Size ${size.toLocaleString('en-GB')} is over the limit of ${ORDER_LIMIT}. Kill switch tripped. Agent quotes pulled.`;
    // The banner is an alert, so this line is not announced a second time.
    return withLines({ ...state, sim, running: false, banner }, ['Order rejected by the risk desk.']);
  }
  if (size > ORDER_LIMIT) {
    return withLines(state, [`Order rejected. The size limit is ${ORDER_LIMIT}.`], true);
  }
  if (state.sim.halted) {
    return withLines(state, ['Order rejected by the risk desk.'], true);
  }
  const result = manualOrder(state.sim, side, size, params(state));
  const verb = side === 'buy' ? 'bought' : 'sold';
  let own = 'No depth on that side. Nothing filled.';
  if (result.filled > 0) {
    const amount = result.filled === size ? `${size}` : `${result.filled} of ${size}`;
    own = `You ${verb} ${amount}. Average price ${(result.average / 10).toFixed(2)}.`;
  }
  const next = withLines({ ...state, sim: result.state }, [own], true);
  return withLines(next, agentLines(state.sim, result.state));
}

export function initPanel(startRunning: boolean): PanelState {
  const skew = 0.5;
  const toxic = 0;
  return {
    sim: createSim(DEFAULT_SEED, { skew, toxic }),
    running: startRunning,
    speed: 1,
    skew,
    toxic,
    banner: null,
    log: [{ id: 1, text: 'Toy model ready.' }],
    logCount: 1,
    notice: null,
  };
}

export function panelReducer(state: PanelState, action: PanelAction): PanelState {
  switch (action.type) {
    case 'tick':
      return state.running ? advance(state) : state;
    case 'step':
      return advance({ ...state, running: false });
    case 'toggle':
      return { ...state, running: !state.running };
    case 'away':
      return state.running
        ? withLines({ ...state, running: false }, ['Paused. The window lost focus.'])
        : state;
    case 'reset': {
      const fresh = initPanel(false);
      const kept = { ...fresh, speed: state.speed, skew: state.skew, toxic: state.toxic };
      const sim = createSim(state.sim.seed, params(kept));
      return withLines({ ...kept, sim, log: [], logCount: state.logCount }, [`Reset to seed ${sim.seed}.`], true);
    }
    case 'speed':
      return { ...state, speed: action.value };
    case 'skew': {
      const skew = Math.min(1, Math.max(0, Math.round(action.value * 10) / 10));
      const next = { ...state, skew };
      return { ...next, sim: refreshQuotes(state.sim, params(next)) };
    }
    case 'toxic':
      return { ...state, toxic: Math.min(1, Math.max(0, action.value)) };
    case 'news': {
      const sim = newsJump(state.sim, params(state));
      const direction = sim.lastJump > 0 ? 'up' : 'down';
      const line = `News jump: mid ${direction} ${ticks(Math.abs(sim.lastJump))} to ${formatPrice(sim.mid)}.`;
      return withLines({ ...state, sim }, [line, ...agentLines(state.sim, sim)], true);
    }
    case 'order':
      return placeOrder(state, action.side, action.text);
    case 'reset-kill': {
      if (!state.sim.halted) {
        return state;
      }
      const sim = setHalted(state.sim, false, params(state));
      return withLines({ ...state, sim, banner: null }, ['Kill switch reset. Agent quoting again.'], true);
    }
  }
}

/** The whole panel in a few short sentences, for screen readers. */
export function summarise(state: PanelState): string {
  const { sim } = state;
  const parts: string[] = [];
  if (sim.halted) {
    parts.push('Kill switch tripped.');
  }
  parts.push(state.running ? 'Running.' : 'Paused.');
  parts.push(`Mid ${formatPrice(sim.mid)}.`);
  if (sim.agentBid || sim.agentAsk) {
    const bid = sim.agentBid ? `bid ${sim.agentBid.size} at ${formatPrice(sim.agentBid.price)}` : 'no bid';
    const ask = sim.agentAsk ? `ask ${sim.agentAsk.size} at ${formatPrice(sim.agentAsk.price)}` : 'no ask';
    parts.push(`Agent quotes: ${bid}, ${ask}.`);
  } else {
    parts.push('The agent has no quotes.');
  }
  parts.push(`Inventory ${signed(sim.inventory)}.`);
  const profit = pnl(sim);
  const direction = profit > 0 ? 'up ' : profit < 0 ? 'down ' : '';
  parts.push(`Toy P&L ${direction}${ticks(Math.abs(profit))}.`);
  const gap = spread(sim);
  if (gap !== null) {
    parts.push(`Spread ${ticks(gap)}.`);
  }
  parts.push(`${sim.fills} ${sim.fills === 1 ? 'fill' : 'fills'}.`);
  return parts.join(' ');
}
