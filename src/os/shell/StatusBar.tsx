/*
 * The status bar, left to right: brand, the ticker of results, its pause and next buttons,
 * a gap, Reset desk, the theme switch, the plain view, Contact, Help and a London clock.
 */
import { useEffect, useState, type RefObject } from 'react';
import { headlineResults, tickerItems, type TickerItem } from '../../content/site';
import { PixelIcon } from '../shared/PixelIcon';
import { EMBLEM } from '../shared/pixelArt';
import type { Theme } from './commands';

/** Cells on the ticker. shell.css hides the second one on a narrow screen. */
const CELLS = 2;
/** Time between steps of the ticker, when motion is allowed. */
const STEP_MS = 4000;

const londonTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** London time as "14:32". */
export function formatLondonTime(date: Date): string {
  return londonTime.format(date);
}

/**
 * The ticker items that are not already on the Summary tiles. The tiles show the
 * headline results, so the ticker would only repeat them.
 */
export function tickerOnly(
  items: readonly TickerItem[] = tickerItems,
  shown: readonly { sentence: string }[] = headlineResults,
): TickerItem[] {
  const onTiles = new Set(shown.map((result) => result.sentence));
  return items.filter((item) => !onTiles.has(item.detail));
}

/** The items on show when the ticker starts at `offset`. It wraps round. */
export function boardCells<T>(items: readonly T[], offset: number, count: number): T[] {
  if (items.length === 0) {
    return [];
  }
  const size = Math.min(count, items.length);
  return Array.from({ length: size }, (_, index) => items[(offset + index) % items.length] as T);
}

function useLondonClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(new Date());
      // Wake just after the next minute starts.
      timer = setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
    };
    timer = setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
    return () => clearTimeout(timer);
  }, []);
  return now;
}

const ITEMS = tickerOnly();

/**
 * The ticker. Without motion it is a still row with a "Next result" button.
 * With motion allowed it steps on one item every four seconds and can be paused.
 * "Next result" is always there, so nothing in the bar moves when the ticker is paused.
 * The moving row is hidden from screen readers. They get a plain list, read once.
 * Each cell carries its full sentence as a tooltip, for the short labels such as MAX DD.
 */
function Board({ reducedMotion }: { reducedMotion: boolean }) {
  const [offset, setOffset] = useState(0);
  const [paused, setPaused] = useState(false);
  // With nothing left to step to, the ticker stays still and needs no buttons.
  const canStep = ITEMS.length > CELLS;
  const canRun = !reducedMotion && canStep;
  const running = canRun && !paused;

  // A new step after each change, so "Next result" while running gives a full four seconds.
  useEffect(() => {
    if (!running) {
      return;
    }
    const timer = setTimeout(() => setOffset((value) => value + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [running, offset]);

  return (
    <div className="os-board">
      <div className="os-board__cells" aria-hidden="true">
        {boardCells(ITEMS, offset, CELLS).map((item) => (
          <span
            key={item.label}
            title={item.detail}
            // Nothing fades in at load. Only an item that steps on later does.
            className={offset > 0 ? 'os-board__cell os-board__cell--step' : 'os-board__cell'}
          >
            <span className="os-board__label">{item.label}</span>
            <span className="os-board__figure">{item.value}</span>
          </span>
        ))}
      </div>
      <ul className="visually-hidden" aria-label="Results">
        {ITEMS.map((item) => (
          <li key={item.label}>{item.detail}</li>
        ))}
      </ul>
      {canRun ? (
        <button
          type="button"
          className="btn os-board__toggle"
          onClick={() => setPaused((value) => !value)}
        >
          {paused ? 'Play ticker' : 'Pause ticker'}
        </button>
      ) : null}
      {canStep ? (
        <button type="button" className="btn" onClick={() => setOffset((value) => value + 1)}>
          Next result
        </button>
      ) : null}
    </div>
  );
}

export interface StatusBarProps {
  reducedMotion: boolean;
  theme: Theme;
  onTheme: (theme: Theme) => void;
  onReset: () => void;
  onPlain: () => void;
  onContact: () => void;
  onHelp: () => void;
  helpOpen: boolean;
  helpButton: RefObject<HTMLButtonElement | null>;
}

export function StatusBar(props: StatusBarProps) {
  const { reducedMotion, theme, onTheme, onReset, onPlain, onContact, onHelp, helpOpen, helpButton } =
    props;
  const now = useLondonClock();

  return (
    <header className="os-bar">
      <h1 className="os-bar__name">
        <PixelIcon art={EMBLEM} size={24} />
        RS DESK
      </h1>
      <Board reducedMotion={reducedMotion} />
      <span className="os-bar__gap" aria-hidden="true" />
      <button type="button" className="btn" onClick={onReset}>
        Reset desk
      </button>
      <div className="os-bar__group" role="group" aria-labelledby="os-theme-label">
        <span className="os-bar__label" id="os-theme-label">
          Theme
        </span>
        <button
          type="button"
          className="btn"
          aria-pressed={theme === 'desk'}
          onClick={() => onTheme('desk')}
        >
          Dark
        </button>
        <button
          type="button"
          className="btn"
          aria-pressed={theme === 'paper'}
          onClick={() => onTheme('paper')}
        >
          Light
        </button>
      </div>
      <button type="button" className="btn" title="Every section on one page" onClick={onPlain}>
        Plain view
      </button>
      <button type="button" className="btn" onClick={onContact}>
        Contact
      </button>
      <button
        type="button"
        className="btn"
        ref={helpButton}
        aria-expanded={helpOpen}
        onClick={onHelp}
      >
        Help
      </button>
      <p className="os-bar__clock">
        <abbr title="London">LON</abbr>{' '}
        <time dateTime={now.toISOString()}>{formatLondonTime(now)}</time>
      </p>
    </header>
  );
}
