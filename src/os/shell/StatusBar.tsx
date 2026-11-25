/*
 * The status bar: desk name, the board of results, a London clock, the theme switch,
 * the way back to the plain view, email and the shortcut list.
 */
import { useEffect, useState, type RefObject } from 'react';
import { links, tickerItems } from '../../content/site';
import type { Theme } from './commands';

/** Cells on the board. shell.css hides the last two on a narrow screen. */
const CELLS = 4;
/** Time between steps of the board, when motion is allowed. */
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

/** The items on show when the board starts at `offset`. It wraps round. */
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

/**
 * The board. Without motion it is a still row with a "Next" button.
 * With motion allowed it steps on one item every four seconds and can be paused.
 * While it is paused the "Next" button is there too.
 * The moving row is hidden from screen readers. They get a plain list, read once.
 */
function Board({ reducedMotion }: { reducedMotion: boolean }) {
  const [offset, setOffset] = useState(0);
  const [paused, setPaused] = useState(false);
  // With nothing left to step to, the board stays still and needs no pause button.
  const canRun = !reducedMotion && tickerItems.length > CELLS;
  const running = canRun && !paused;

  useEffect(() => {
    if (!running) {
      return;
    }
    const timer = setInterval(() => setOffset((value) => value + 1), STEP_MS);
    return () => clearInterval(timer);
  }, [running]);

  return (
    <div className="os-board">
      <div className="os-board__cells" aria-hidden="true">
        {boardCells(tickerItems, offset, CELLS).map((item) => (
          <span
            key={item.label}
            // Nothing fades in at load. Only an item that steps on later does.
            className={offset > 0 ? 'os-board__cell os-board__cell--step' : 'os-board__cell'}
          >
            <span className="os-board__label">{item.label}</span>
            <span className="os-board__figure">{item.value}</span>
          </span>
        ))}
      </div>
      <ul className="visually-hidden" aria-label="Results">
        {tickerItems.map((item) => (
          <li key={item.label}>{item.detail}</li>
        ))}
      </ul>
      {running ? null : (
        <button type="button" className="btn" onClick={() => setOffset((value) => value + 1)}>
          Next
        </button>
      )}
      {canRun ? (
        <button type="button" className="btn" onClick={() => setPaused((value) => !value)}>
          {paused ? 'Run board' : 'Pause board'}
        </button>
      ) : null}
    </div>
  );
}

export interface StatusBarProps {
  reducedMotion: boolean;
  theme: Theme;
  onTheme: (theme: Theme) => void;
  onPlain: () => void;
  onHelp: () => void;
  helpOpen: boolean;
  helpButton: RefObject<HTMLButtonElement | null>;
}

export function StatusBar(props: StatusBarProps) {
  const { reducedMotion, theme, onTheme, onPlain, onHelp, helpOpen, helpButton } = props;
  const now = useLondonClock();
  const email = links.find((link) => link.id === 'email');

  return (
    <header className="os-bar">
      <h1 className="os-bar__name">RS DESK</h1>
      <Board reducedMotion={reducedMotion} />
      <p className="os-bar__clock">
        <abbr title="London">LON</abbr>{' '}
        <time dateTime={now.toISOString()}>{formatLondonTime(now)}</time>
      </p>
      <div className="os-bar__group" role="group" aria-label="Theme">
        <button
          type="button"
          className="btn"
          aria-pressed={theme === 'desk'}
          onClick={() => onTheme('desk')}
        >
          Desk
        </button>
        <button
          type="button"
          className="btn"
          aria-pressed={theme === 'paper'}
          onClick={() => onTheme('paper')}
        >
          Paper
        </button>
      </div>
      <button type="button" className="btn" onClick={onPlain}>
        Plain view
      </button>
      {email ? (
        <a className="btn" href={email.href}>
          {email.label}
        </a>
      ) : null}
      <button
        type="button"
        className="btn"
        ref={helpButton}
        aria-expanded={helpOpen}
        onClick={onHelp}
      >
        Shortcuts
      </button>
    </header>
  );
}
