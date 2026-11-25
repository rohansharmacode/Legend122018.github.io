/*
 * Console (CLI). A command line over the content model.
 * It opens on two lines that say what it is for. Nothing on the desk needs it.
 * The output is a role="log" region and the input is a real, labelled text input.
 * interpret.ts decides what a line means. This file shows the result and carries out the action.
 * There is no typewriter effect. Only the "sprt" egg prints over time, and only with motion allowed.
 */
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { site } from '../../../content/site';
import { getApp } from '../../registry';
import { sendShellCommand } from '../../shell/commands';
import type { AppProps } from '../../types';
import { complete } from './complete';
import { EMPTY_HISTORY, newer, older, record } from './history';
import { copyAddress } from '../../shared/clipboard';
import {
  CLEARED,
  COPIED,
  COPY_FAILED,
  INTRO,
  PROMPT,
  interpret,
  noAnswerLine,
} from './interpret';
import { runSprt, sprtText } from './sprt';
import { TICKET_TITLE, out, type OutputLine, type TicketRow, type TicketValue } from './text';
import { PixelIcon } from '../../shared/PixelIcon';
import { EMBLEM } from '../../shared/pixelArt';
import './terminal.css';

interface LogLine extends OutputLine {
  id: number;
  /** A "row" is a checkpoint of the egg. It shows like "out" but is not read out. */
  kind: 'echo' | 'out' | 'row';
}

/** Lines the egg still has to print, with their kind. */
interface WaitingGroup {
  lines: OutputLine[];
  kind: LogLine['kind'];
}

/** Buttons for the common commands. A press runs the command. */
const CHIPS: readonly string[] = [
  'help',
  'projects',
  'competitions',
  'experience',
  'contact',
  'profile',
  'clear',
];

/** Oldest lines drop off after this many. */
const LOG_LIMIT = 400;

/** Gap between rows of the egg when motion is allowed. */
const ROW_GAP_MS = 150;

/** The log follows new lines only while its end is within this many pixels of view. */
const PIN_SLACK_PX = 24;

function LineText({ line }: { line: OutputLine }) {
  const link = line.link;
  const at = link ? line.text.indexOf(link.text) : -1;
  if (!link || at === -1) {
    return <>{line.text}</>;
  }
  const external = /^https?:/.test(link.href);
  return (
    <>
      {line.text.slice(0, at)}
      {external ? (
        <a href={link.href} target="_blank" rel="noreferrer noopener">
          {link.text}
          <span className="visually-hidden"> (opens in a new tab)</span>
        </a>
      ) : (
        <a href={link.href}>{link.text}</a>
      )}
      {line.text.slice(at + link.text.length)}
    </>
  );
}

function TicketValueText({ value }: { value: TicketValue }) {
  if (!value.href) {
    return <>{value.text}</>;
  }
  if (/^https?:/.test(value.href)) {
    return (
      <a href={value.href} target="_blank" rel="noreferrer noopener">
        {value.text}
        <span className="visually-hidden"> (opens in a new tab)</span>
      </a>
    );
  }
  return <a href={value.href}>{value.text}</a>;
}

/** The profile card: the RS emblem beside a list of keys and values. */
function TicketCard({ rows }: { rows: readonly TicketRow[] }) {
  return (
    <div className="terminal-ticket">
      <PixelIcon art={EMBLEM} size={96} className="terminal-ticket__mark" />
      <div className="terminal-ticket__body">
        <div className="terminal-ticket__title">{TICKET_TITLE}</div>
        <dl className="terminal-ticket__rows">
          {rows.map((row) => (
            <div key={row.key} className="terminal-ticket__row">
              <dt>{row.key}</dt>
              {row.values.map((value) => (
                <dd key={`${value.figure ?? ''} ${value.text}`}>
                  {value.figure ? (
                    <span className="terminal-ticket__figure">{value.figure}</span>
                  ) : null}
                  <span>
                    <TicketValueText value={value} />
                  </span>
                </dd>
              ))}
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

/** What the Console shows when it opens. */
function bootLog(): LogLine[] {
  return INTRO.map((text, id) => ({ id, kind: 'out', text }));
}

export default function TerminalApp({ windowId, os }: AppProps) {
  const [log, setLog] = useState<LogLine[]>(bootLog);
  const [value, setValue] = useState('');
  const history = useRef(EMPTY_HISTORY);
  const nextId = useRef(log.length);
  /** Groups of egg lines still to print, and the timer that prints them. */
  const waiting = useRef<WaitingGroup[]>([]);
  const timer = useRef<number | null>(null);
  /**
   * True while the end of the log is in view. A visitor who scrolls up to read is left there.
   * It starts false, so the Console opens on the top of the ticket.
   */
  const pinned = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const hintId = useId();

  const append = useCallback((lines: readonly OutputLine[], kind: LogLine['kind'] = 'out') => {
    if (lines.length === 0) {
      return;
    }
    const added = lines.map((line) => {
      const id = nextId.current;
      nextId.current += 1;
      return { ...line, id, kind };
    });
    setLog((current) => [...current, ...added].slice(-LOG_LIMIT));
  }, []);

  const stopTimer = useCallback(() => {
    if (timer.current !== null) {
      window.clearInterval(timer.current);
      timer.current = null;
    }
  }, []);

  /** Print anything the egg still holds, at once. */
  const flushWaiting = useCallback(() => {
    stopTimer();
    for (const group of waiting.current) {
      append(group.lines, group.kind);
    }
    waiting.current = [];
  }, [append, stopTimer]);

  const startSprt = useCallback(() => {
    const text = sprtText(runSprt(Math.random), os.reducedMotion);
    if (text.rows.length === 0) {
      append([out(text.header), ...text.verdict.map(out)]);
      return;
    }
    append([out(text.header)]);
    waiting.current = [
      ...text.rows.map((row): WaitingGroup => ({ lines: [out(row)], kind: 'row' })),
      { lines: text.verdict.map(out), kind: 'out' },
    ];
    timer.current = window.setInterval(() => {
      const group = waiting.current.shift();
      if (group) {
        append(group.lines, group.kind);
      }
      if (waiting.current.length === 0) {
        stopTimer();
      }
    }, ROW_GAP_MS);
  }, [append, os.reducedMotion, stopTimer]);

  const run = useCallback(
    (raw: string) => {
      const typed = raw.trim();
      if (typed === '') {
        return;
      }
      flushWaiting();
      // A command from the visitor brings the newest output back into view.
      pinned.current = true;
      history.current = record(history.current, typed);
      const { lines, action } = interpret(typed, site);

      if (action?.type === 'clear') {
        setLog([]);
        append([out(CLEARED)]);
        return;
      }
      append([out(`${PROMPT} ${typed}`)], 'echo');
      append(lines);

      switch (action?.type) {
        case 'open':
          if (action.args) {
            os.openApp(action.app, action.args);
          } else {
            os.openApp(action.app);
          }
          break;
        case 'view':
          os.setView(action.view);
          break;
        case 'shell': {
          // The shell acts on the window behind this one and gives back the line to print.
          const reply = sendShellCommand(action.input, windowId);
          append([reply ? out(reply) : noAnswerLine(action.input)]);
          break;
        }
        case 'sprt':
          startSprt();
          break;
        case 'copy':
          void copyAddress().then((ok) => append([out(ok ? COPIED : COPY_FAILED)]));
          break;
        default:
          break;
      }
    },
    [append, flushWaiting, os, startSprt, windowId],
  );

  // Stop the egg timer when the window closes.
  useEffect(() => stopTimer, [stopTimer]);

  // Keep the newest line in view, unless the visitor has scrolled up to read.
  useEffect(() => {
    const element = logRef.current;
    if (element && pinned.current) {
      element.scrollTop = element.scrollHeight;
    }
  }, [log]);

  function onLogScroll() {
    const element = logRef.current;
    if (element) {
      pinned.current =
        element.scrollHeight - element.scrollTop - element.clientHeight <= PIN_SLACK_PX;
    }
  }

  // Put the caret in the input when the Console opens, unless focus is busy in another window.
  // At page load the Console is open behind the focused window. It does not take focus then.
  useEffect(() => {
    const active = document.activeElement;
    const frame = rootRef.current?.closest('[role="dialog"]');
    if (frame?.getAttribute('data-focused') === 'false') {
      return;
    }
    if (!active || active === document.body || frame?.contains(active)) {
      inputRef.current?.focus();
    }
  }, []);

  // When the window itself is given focus (from the dock, or as the next window down),
  // pass it on to the input, so the visitor can type at once. Tab still leaves as usual.
  useEffect(() => {
    const frame = rootRef.current?.closest('[role="dialog"]');
    if (!frame) {
      return;
    }
    const onFrameFocus = (event: Event) => {
      if (event.target === frame) {
        inputRef.current?.focus();
      }
    };
    frame.addEventListener('focus', onFrameFocus);
    return () => frame.removeEventListener('focus', onFrameFocus);
  }, []);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    run(value);
    setValue('');
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) {
      return;
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      const step =
        event.key === 'ArrowUp' ? older(history.current, value) : newer(history.current);
      if (step) {
        event.preventDefault();
        history.current = step.history;
        setValue(step.value);
      }
      return;
    }
    if (event.key === 'Tab' && !event.shiftKey) {
      // Complete only with the caret at the end. With nothing to complete, Tab moves focus as usual.
      const atEnd = event.currentTarget.selectionStart === value.length;
      const completed = atEnd ? complete(value, site) : null;
      if (completed !== null) {
        event.preventDefault();
        setValue(completed);
        os.announce(`Completed: ${completed.trim()}`);
      }
    }
  }

  return (
    <div className="terminal" ref={rootRef}>
      <h2 className="visually-hidden">{getApp('terminal').title}</h2>

      <div
        ref={logRef}
        className="terminal-log focus-inset"
        role="log"
        aria-label="Console output"
        tabIndex={0}
        onScroll={onLogScroll}
      >
        {log.map((line) =>
          line.ticket ? (
            <TicketCard key={line.id} rows={line.ticket} />
          ) : line.cells ? (
            // A help row: two cells, so a wrapped line stays in its column.
            <p key={line.id} className="terminal-line terminal-line--cells">
              <span className="terminal-cell">{line.cells[0]}</span>
              <span className="terminal-cell">{line.cells[1]}</span>
            </p>
          ) : (
            // The log is a polite live region. Egg rows opt out, so a screen reader hears the
            // header and the verdict and not a queue of checkpoints.
            <p
              key={line.id}
              className={`terminal-line terminal-line--${line.kind}`}
              aria-live={line.kind === 'row' ? 'off' : undefined}
            >
              <LineText line={line} />
            </p>
          ),
        )}
      </div>

      <form className="terminal-form" onSubmit={onSubmit}>
        <label className="visually-hidden" htmlFor={inputId}>
          Console command
        </label>
        <span className="terminal-prompt" aria-hidden="true">
          {PROMPT}
        </span>
        <input
          ref={inputRef}
          id={inputId}
          className="field terminal-input"
          type="text"
          value={value}
          maxLength={200}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          aria-describedby={hintId}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <button type="submit" className="btn btn--primary">
          Run
        </button>
      </form>

      {/* Read out with the input. Not drawn, so the log keeps the room. Help has the same words. */}
      <p id={hintId} className="visually-hidden">
        Up and Down recall commands. Tab completes a name. With nothing to complete, Tab leaves the
        console.
      </p>

      <div className="terminal-chips" role="group" aria-label="Common commands">
        {CHIPS.map((command) => (
          <button key={command} type="button" className="btn" onClick={() => run(command)}>
            {command}
          </button>
        ))}
      </div>
    </div>
  );
}
