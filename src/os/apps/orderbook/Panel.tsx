/*
 * The running toy model: depth ladder, readouts, controls, fill log and recent trades.
 * This file and the engine load only after the visitor presses "Run toy model".
 * Everything here is DOM. There is no canvas.
 */
import {
  useEffect,
  useId,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import type { OsApi } from '../../types';
import { LEVELS, MAX_DEPTH, QUOTE_SIZE, formatPrice, ladder, pnl, spread, type LadderRow } from './engine';
import {
  SPEEDS,
  TOXIC_SHARES,
  initPanel,
  panelReducer,
  signed,
  summarise,
  ticks,
} from './panel-state';

/** Time between steps at 1x. Slow enough to read each change. */
export const STEP_MS = 800;
/** The text for screen readers changes no more often than this. */
export const SUMMARY_MS = 5000;
const TAPE_ROWS = 6;
/** Bar scale. A full bar is this much size at one price. */
const BAR_FULL = MAX_DEPTH + QUOTE_SIZE;

/** Follow a value, but let it change at most once per interval. */
function useThrottled(value: string, interval: number): string {
  const [shown, setShown] = useState(value);
  const lastChange = useRef(0);
  useEffect(() => {
    const show = () => {
      lastChange.current = Date.now();
      setShown(value);
    };
    const wait = lastChange.current + interval - Date.now();
    if (wait <= 0) {
      show();
      return undefined;
    }
    const timer = window.setTimeout(show, wait);
    return () => window.clearTimeout(timer);
  }, [value, interval]);
  return shown;
}

function bar(size: number): CSSProperties {
  return { '--orderbook-bar': `${Math.min(100, Math.round((size / BAR_FULL) * 100))}%` } as CSSProperties;
}

function LadderRowView({ row }: { row: LadderRow }) {
  return (
    <tr className={row.isMid ? 'orderbook__row orderbook__row--mid' : 'orderbook__row'}>
      <td className="orderbook__cell orderbook__cell--bid" style={bar(row.bid + row.agentBid)}>
        {row.agentBid > 0 && <span className="orderbook__mm">MM {row.agentBid} B</span>}
        {row.bid > 0 && <span>{row.bid} B</span>}
      </td>
      <th scope="row" className="orderbook__price">
        {formatPrice(row.price)}
        {row.isMid && ' '}
        {row.isMid && <span className="orderbook__mid">mid</span>}
      </th>
      <td className="orderbook__cell orderbook__cell--ask" style={bar(row.ask + row.agentAsk)}>
        {row.agentAsk > 0 && <span className="orderbook__mm">{row.agentAsk} A MM</span>}
        {row.ask > 0 && <span>{row.ask} A</span>}
      </td>
    </tr>
  );
}

export default function Panel({ os }: { os: OsApi }) {
  const [state, dispatch] = useReducer(
    panelReducer,
    // Under reduced motion the model moves only on Step, until the visitor presses Run.
    !os.reducedMotion && !document.hidden,
    initPanel,
  );
  const id = useId();
  const runButton = useRef<HTMLButtonElement>(null);
  const logList = useRef<HTMLDivElement>(null);
  const announced = useRef(0);
  const [sizeText, setSizeText] = useState('10');
  const { sim } = state;

  // The poster's button is gone, so give the keyboard a place to stand.
  useEffect(() => {
    runButton.current?.focus();
  }, []);

  // The clock.
  useEffect(() => {
    if (!state.running) {
      return undefined;
    }
    const timer = window.setInterval(() => dispatch({ type: 'tick' }), STEP_MS / state.speed);
    return () => window.clearInterval(timer);
  }, [state.running, state.speed]);

  // Pause when the browser window loses focus or the tab is hidden. It does not resume by itself.
  useEffect(() => {
    const away = () => dispatch({ type: 'away' });
    const onVisibility = () => {
      if (document.hidden) {
        away();
      }
    };
    window.addEventListener('blur', away);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', away);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // One polite announcement for the result of each action the visitor takes.
  useEffect(() => {
    if (state.notice && state.notice.id !== announced.current) {
      announced.current = state.notice.id;
      os.announce(state.notice.text);
    }
  }, [state.notice, os]);

  // Keep the newest log line in view.
  useEffect(() => {
    const list = logList.current;
    if (list) {
      list.scrollTop = list.scrollHeight;
    }
  }, [state.logCount]);

  const summary = useThrottled(summarise(state), SUMMARY_MS);

  // The reset button leaves with the banner. Move focus first, so it does not fall to the page.
  const resetKill = () => {
    runButton.current?.focus();
    dispatch({ type: 'reset-kill' });
  };

  const onLadderKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === ' ' && event.target === event.currentTarget) {
      event.preventDefault();
      dispatch({ type: 'toggle' });
    }
  };

  const profit = pnl(sim);
  const gap = spread(sim);
  const flash = sim.halted && !os.reducedMotion;
  const trades = sim.tape.slice(-TAPE_ROWS).reverse();

  return (
    <div className="orderbook__panel">
      <p className="visually-hidden" role="status">
        {summary}
      </p>

      {state.banner && (
        <div className="orderbook__banner" role="alert">
          <p>{state.banner}</p>
          <button type="button" className="btn" onClick={resetKill}>
            Reset kill switch
          </button>
        </div>
      )}

      <div className="orderbook__main">
        <div
          className={flash ? 'orderbook__ladder orderbook__ladder--flash focus-inset' : 'orderbook__ladder focus-inset'}
          role="group"
          aria-label="Depth ladder. Space runs or pauses the toy model."
          tabIndex={0}
          onKeyDown={onLadderKey}
        >
          <table className="orderbook__table">
            <caption>
              {LEVELS} levels a side. B is a bid, A is an ask. MM marks the agent&apos;s own quotes.
            </caption>
            <thead>
              <tr>
                <th scope="col">Bid size</th>
                <th scope="col">Price</th>
                <th scope="col">Ask size</th>
              </tr>
            </thead>
            <tbody>
              {ladder(sim).map((row) => (
                <LadderRowView key={row.price} row={row} />
              ))}
            </tbody>
          </table>
        </div>

        <div className="orderbook__side">
          <dl className="orderbook__readouts">
            <div>
              <dt>Inventory</dt>
              <dd>{signed(sim.inventory)}</dd>
            </div>
            <div>
              <dt>Toy P&amp;L</dt>
              <dd className={profit > 0 ? 'orderbook__up' : profit < 0 ? 'orderbook__down' : undefined}>
                {profit !== 0 && <span aria-hidden="true">{profit > 0 ? '▲ ' : '▼ '}</span>}
                {signed(profit)} {Math.abs(profit) === 1 ? 'tick' : 'ticks'}
              </dd>
            </div>
            <div>
              <dt>Spread</dt>
              <dd>{gap === null ? 'none' : ticks(gap)}</dd>
            </div>
            <div>
              <dt>Fills</dt>
              <dd>{sim.fills}</dd>
            </div>
            <div>
              <dt>Seed</dt>
              <dd>{sim.seed}</dd>
            </div>
          </dl>
          <p className="orderbook__note">
            Figures on this panel come from the toy. They are not results from the real simulator.
          </p>

          <div className="orderbook__controls">
            <div className="orderbook__line">
              <button
                ref={runButton}
                type="button"
                className="btn btn--primary"
                onClick={() => dispatch({ type: 'toggle' })}
              >
                {state.running ? 'Pause' : 'Run'}
              </button>
              <button type="button" className="btn" onClick={() => dispatch({ type: 'step' })}>
                Step
              </button>
              <button type="button" className="btn" onClick={() => dispatch({ type: 'reset' })}>
                Reset
              </button>
            </div>

            <fieldset className="orderbook__choice">
              <legend>Speed</legend>
              {SPEEDS.map((speed) => (
                <label key={speed}>
                  <input
                    type="radio"
                    name={`${id}-speed`}
                    checked={state.speed === speed}
                    onChange={() => dispatch({ type: 'speed', value: speed })}
                  />
                  {speed}x
                </label>
              ))}
            </fieldset>

            <div className="orderbook__line">
              <label htmlFor={`${id}-skew`}>Inventory skew</label>
              <input
                id={`${id}-skew`}
                className="orderbook__range"
                type="range"
                min={0}
                max={1}
                step={0.1}
                value={state.skew}
                onChange={(event) => dispatch({ type: 'skew', value: Number(event.target.value) })}
              />
              {/* A plain span: the slider already speaks its own value. */}
              <span className="orderbook__value">{state.skew.toFixed(1)}</span>
            </div>

            <fieldset className="orderbook__choice">
              <legend>Toxic flow</legend>
              {TOXIC_SHARES.map((share) => (
                <label key={share}>
                  <input
                    type="radio"
                    name={`${id}-toxic`}
                    checked={state.toxic === share}
                    onChange={() => dispatch({ type: 'toxic', value: share })}
                  />
                  {share === 0 ? 'off' : `${Math.round(share * 100)}%`}
                </label>
              ))}
            </fieldset>

            <div className="orderbook__line">
              <button type="button" className="btn" onClick={() => dispatch({ type: 'news' })}>
                Fire news jump
              </button>
            </div>

            <div className="orderbook__line" role="group" aria-label="Manual market order">
              <label htmlFor={`${id}-size`}>Order size</label>
              <input
                id={`${id}-size`}
                className="field orderbook__size"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={12}
                value={sizeText}
                onChange={(event) => setSizeText(event.target.value)}
              />
              <button
                type="button"
                className="btn"
                onClick={() => dispatch({ type: 'order', side: 'buy', text: sizeText })}
              >
                Buy
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => dispatch({ type: 'order', side: 'sell', text: sizeText })}
              >
                Sell
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="orderbook__feeds">
        <section aria-labelledby={`${id}-log`}>
          <h3 id={`${id}-log`} className="orderbook__heading">
            Fill log
          </h3>
          {/* Not live: at speed it would talk without a pause. The status text above stands in. */}
          {/* The log role sits on a wrapper, so the list inside keeps its list items. */}
          <div
            ref={logList}
            className="orderbook__log focus-inset"
            role="log"
            aria-live="off"
            aria-labelledby={`${id}-log`}
            tabIndex={0}
          >
            <ol>
              {state.log.map((line) => (
                <li key={line.id}>{line.text}</li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby={`${id}-tape`}>
          <h3 id={`${id}-tape`} className="orderbook__heading">
            Recent trades
          </h3>
          {trades.length === 0 ? (
            <p className="orderbook__empty">No trades yet.</p>
          ) : (
            <table className="table orderbook__tape" aria-labelledby={`${id}-tape`}>
              <thead>
                <tr>
                  <th scope="col">Side</th>
                  <th scope="col" className="num">
                    Size
                  </th>
                  <th scope="col" className="num">
                    Price
                  </th>
                  <th scope="col">Maker</th>
                </tr>
              </thead>
              <tbody>
                {trades.map((trade) => (
                  <tr key={trade.id}>
                    <td className={trade.side === 'buy' ? 'orderbook__up' : 'orderbook__down'}>
                      <span aria-hidden="true">{trade.side === 'buy' ? '▲ ' : '▼ '}</span>
                      {trade.side === 'buy' ? 'Buy' : 'Sell'}
                    </td>
                    <td className="num">{trade.size}</td>
                    <td className="num">{formatPrice(trade.price)}</td>
                    <td>{trade.agent ? 'MM' : 'Book'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </div>
  );
}
