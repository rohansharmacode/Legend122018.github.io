/*
 * The status bar: brand, the board of results, the title of the focused window, the
 * London session, a frame-time readout, the theme switch, the way back to the plain view,
 * email, the shortcut list and a London clock.
 */
import { useEffect, useState, type RefObject } from 'react';
import { links, tickerItems } from '../../content/site';
import { PixelIcon } from '../shared/PixelIcon';
import { EMBLEM } from '../shared/pixelArt';
import type { Theme } from './commands';

/** Cells on the board. shell.css hides the second one on a narrow screen. */
const CELLS = 2;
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

const londonParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Minutes after midnight, London time, when the session opens and closes. */
const SESSION_OPEN = 8 * 60;
const SESSION_CLOSE = 16 * 60 + 30;

export const SESSION_NOTE = 'London cash equity hours. Bank holidays are not checked.';

/** True from 08:00 until 16:30 London time, Monday to Friday. Bank holidays are not checked. */
export function isSessionOpen(date: Date): boolean {
  const parts = londonParts.formatToParts(date);
  const read = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  const weekday = read('weekday');
  if (weekday === 'Sat' || weekday === 'Sun') {
    return false;
  }
  const minutes = Number(read('hour')) * 60 + Number(read('minute'));
  return minutes >= SESSION_OPEN && minutes < SESSION_CLOSE;
}

/** The mean of the frame intervals, as "16.7". */
export function formatTick(intervals: readonly number[]): string {
  if (intervals.length === 0) {
    return '';
  }
  const mean = intervals.reduce((sum, value) => sum + value, 0) / intervals.length;
  return mean.toFixed(1);
}

/** Frames in the mean. */
const TICK_FRAMES = 60;
/** The readout changes this often, not on every frame. */
const TICK_SHOW_MS = 1000;

/**
 * Mean frame interval over the last 60 frames, in milliseconds. A live reading from this
 * page, not market data. It measures nothing when `active` is false.
 */
function useTick(active: boolean): string {
  const [text, setText] = useState('');
  useEffect(() => {
    if (!active || typeof window.requestAnimationFrame !== 'function') {
      setText('');
      return;
    }
    const intervals: number[] = [];
    let last = 0;
    let shown = 0;
    let frame = window.requestAnimationFrame(function step(now: number) {
      if (last > 0) {
        intervals.push(now - last);
        if (intervals.length > TICK_FRAMES) {
          intervals.shift();
        }
      }
      last = now;
      if (now - shown >= TICK_SHOW_MS && intervals.length > 0) {
        shown = now;
        setText(formatTick(intervals));
      }
      frame = window.requestAnimationFrame(step);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [active]);
  return text;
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
        // The short word is on the button. The full name is for assistive technology.
        <button
          type="button"
          className="btn"
          aria-label={paused ? 'Run board' : 'Pause board'}
          onClick={() => setPaused((value) => !value)}
        >
          {paused ? 'Run' : 'Pause'}
        </button>
      ) : null}
    </div>
  );
}

export interface StatusBarProps {
  reducedMotion: boolean;
  theme: Theme;
  /** Title of the focused window. Empty when no window is open. */
  activeTitle: string;
  onTheme: (theme: Theme) => void;
  onPlain: () => void;
  onHelp: () => void;
  helpOpen: boolean;
  helpButton: RefObject<HTMLButtonElement | null>;
}

export function StatusBar(props: StatusBarProps) {
  const { reducedMotion, theme, activeTitle, onTheme, onPlain, onHelp, helpOpen, helpButton } =
    props;
  const now = useLondonClock();
  const tick = useTick(!reducedMotion);
  const email = links.find((link) => link.id === 'email');
  const open = isSessionOpen(now);

  return (
    <header className="os-bar">
      <h1 className="os-bar__name">
        <PixelIcon art={EMBLEM} size={24} />
        RS DESK
      </h1>
      <Board reducedMotion={reducedMotion} />
      <p className="os-bar__active">
        <span aria-hidden="true">&gt; </span>
        <span className="visually-hidden">Focused window: </span>
        {activeTitle || 'No window'}
      </p>
      <p className="os-bar__session" data-open={open} title={SESSION_NOTE}>
        {open ? 'SESSION OPEN' : 'SESSION CLOSED'}
        <span className="visually-hidden">. {SESSION_NOTE}</span>
      </p>
      {tick ? (
        // A reading that changes every second. Screen readers are spared it.
        <p className="os-bar__tick" aria-hidden="true">
          TICK {tick} MS
        </p>
      ) : null}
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
      <p className="os-bar__clock">
        <abbr title="London">LON</abbr>{' '}
        <time dateTime={now.toISOString()}>{formatLondonTime(now)}</time>
      </p>
    </header>
  );
}
