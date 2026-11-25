/*
 * The running demo: board, evaluation bar, move list and controls.
 * index.tsx loads this file only after the visitor presses "Run browser demo".
 */
import {
  useEffect,
  useId,
  useMemo,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type FormEvent,
} from 'react';
import { Chess, type Square } from 'chess.js';
import type { OsApi } from '../../types';
import { Board } from './Board';
import { TEXT } from './copy';
import { MAX_DEPTH, MIN_DEPTH } from './engine';
import { createEngineClient, type EngineClient } from './engineClient';
import {
  describeMove,
  engineToMove,
  evalShare,
  formatEval,
  humanToMove,
  initialState,
  moveRows,
  outcomeText,
  pieceName,
  playMove,
  reducer,
  sidesText,
  statusText,
  targetsFrom,
  turnOf,
  type Mode,
} from './state';

/** Shortest time between two moves when the engine plays itself. Slow enough to follow. */
const WATCH_PACE_MS = 900;
/** Shortest time before the engine answers the visitor, so the reply does not land with the move. */
const REPLY_PACE_MS = 300;
/** For the first few moves the engine picks between moves this close to its best, so games differ. */
const OPENING_PLIES = 4;
const OPENING_VARIETY = 10;

const MODES: { mode: Mode; label: string }[] = [
  { mode: 'watch', label: 'Watch' },
  { mode: 'white', label: 'Play White' },
  { mode: 'black', label: 'Play Black' },
];

const DEPTHS = Array.from({ length: MAX_DEPTH - MIN_DEPTH + 1 }, (_, index) => MIN_DEPTH + index);

export default function GameView({ os }: { os: OsApi }) {
  const [state, dispatch] = useReducer(reducer, undefined, initialState);
  const [typed, setTyped] = useState('');
  const [typedIllegal, setTypedIllegal] = useState(false);
  const id = useId();

  // The shell may hand over a new os object on any render. Effects read it through a ref.
  const osRef = useRef(os);
  osRef.current = os;
  const stateRef = useRef(state);
  stateRef.current = state;

  const rootRef = useRef<HTMLDivElement>(null);
  const pauseRef = useRef<HTMLButtonElement>(null);
  const movesRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<EngineClient | null>(null);

  const announce = (message: string) => osRef.current.announce(message);

  // The button that started the demo is gone. Put focus on Pause: the board is already moving.
  // If the visitor has moved on to something else in the meantime, leave focus where it is.
  useEffect(() => {
    const active = document.activeElement;
    if (!active || active === document.body) pauseRef.current?.focus();
    osRef.current.announce(`${TEXT.watching} ${sidesText('watch')}`);
  }, []);

  useEffect(
    () => () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    },
    [],
  );

  // A game the engine plays against itself pauses when the browser window loses focus.
  useEffect(() => {
    const pause = () => dispatch({ type: 'auto-pause' });
    const onVisibility = () => {
      if (document.hidden) pause();
    };
    window.addEventListener('blur', pause);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', pause);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // It also pauses when focus moves to another desk window or to the command line.
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget;
    const root = rootRef.current;
    if (!root || !(next instanceof Node)) return;
    const frame = root.closest('[role="dialog"]') ?? root;
    if (frame.contains(next)) return;
    const now = stateRef.current;
    if (now.mode === 'watch' && !now.paused && !now.outcome && !now.failed) {
      announce('Chess paused.');
    }
    dispatch({ type: 'auto-pause' });
  };

  // Ask the engine for a move whenever it is the engine's turn.
  const wantsEngine = engineToMove(state);
  const { fen, depth, stepping, mode } = state;
  useEffect(() => {
    if (!wantsEngine) return undefined;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const started = Date.now();
    const pace = stepping ? 0 : mode === 'watch' ? WATCH_PACE_MS : REPLY_PACE_MS;
    const { hashes, sans } = stateRef.current;
    engineRef.current ??= createEngineClient();
    engineRef.current
      .search({ fen, depth, history: hashes, variety: sans.length < OPENING_PLIES ? OPENING_VARIETY : 0 })
      .then((result) => {
        const finish = () => {
          if (cancelled) return;
          const move = result.move ? playMove(fen, result.move) : null;
          if (!move) {
            dispatch({ type: 'failed' });
            return;
          }
          // The engine scores for the side to move. The bar reads from the side of White.
          dispatch({ type: 'played', move, score: turnOf(fen) === 'w' ? result.score : -result.score });
        };
        const wait = pace - (Date.now() - started);
        if (wait > 0) timer = setTimeout(finish, wait);
        else finish();
      })
      .catch(() => {
        if (!cancelled) dispatch({ type: 'failed' });
      });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [wantsEngine, fen, depth, stepping, mode]);

  // Say each move, and keep the newest one in view.
  const { last, outcome } = state;
  useEffect(() => {
    if (!last) return;
    osRef.current.announce(describeMove(last, outcome));
    const list = movesRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [last, outcome]);

  const { failed } = state;
  useEffect(() => {
    if (failed) osRef.current.announce(TEXT.stopped);
  }, [failed]);

  const canMove = humanToMove(state);
  const targets = useMemo(
    () => (state.selected ? targetsFrom(state.fen, state.selected) : []),
    [state.fen, state.selected],
  );

  const activate = (square: Square) => {
    if (!canMove) {
      announce(state.mode === 'watch' && !state.outcome && !state.failed ? TEXT.watchHint : statusText(state));
      return;
    }
    const piece = new Chess(state.fen).get(square);
    const own = piece?.color === turnOf(state.fen);
    if (state.selected) {
      if (square === state.selected) {
        dispatch({ type: 'select', square: null });
        announce('Put back.');
        return;
      }
      // A pawn that reaches the last rank becomes a queen. The Move field takes other choices ("e8=N").
      const move = playMove(state.fen, { from: state.selected, to: square, promotion: 'q' });
      if (move) {
        dispatch({ type: 'played', move });
        return;
      }
      if (!own) {
        announce(TEXT.illegal);
        return;
      }
    }
    if (piece && own) {
      dispatch({ type: 'select', square });
      announce(`Picked up ${pieceName(piece)} on ${square}.`);
    }
  };

  const cancel = () => {
    dispatch({ type: 'select', square: null });
    announce('Put back.');
  };

  const submitTyped = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = typed.trim();
    if (!text || !canMove) return;
    const move = playMove(state.fen, text);
    if (!move) {
      setTypedIllegal(true);
      announce(TEXT.illegal);
      return;
    }
    setTyped('');
    setTypedIllegal(false);
    dispatch({ type: 'played', move });
  };

  const evaluation = formatEval(state.evalCp);
  const mated = state.outcome === 'white-wins' || state.outcome === 'black-wins';
  const evalText =
    mated && state.outcome ? outcomeText(state.outcome) : `${evaluation.value}, ${evaluation.verdict}`;
  const share = { '--chess-share': `${(evalShare(state.evalCp) * 100).toFixed(1)}%` } as CSSProperties;
  const over = state.outcome !== null;

  return (
    <div className="chess-game" ref={rootRef} onBlur={onBlur}>
      <div className="chess-main">
        <div className="chess-stage">
          <div className={`chess-eval${state.flipped ? ' chess-eval--flipped' : ''}`} aria-hidden="true">
            <div className="chess-eval-fill" style={share} />
          </div>
          <Board
            fen={state.fen}
            flipped={state.flipped}
            selected={state.selected}
            targets={targets}
            last={state.last}
            animate={!os.reducedMotion}
            onActivate={activate}
            onCancel={cancel}
          />
        </div>

        <div className="chess-side">
          <h3 className="chess-heading" id={`${id}-moves`}>
            Moves
          </h3>
          <div
            className="chess-moves focus-inset"
            ref={movesRef}
            role="group"
            aria-labelledby={`${id}-moves`}
            tabIndex={0}
          >
            {state.sans.length === 0 ? (
              <p className="chess-moves-empty">No moves yet.</p>
            ) : (
              <ol>
                {moveRows(state.sans).map((row, index) => (
                  <li key={index}>
                    <span>{row.white}</span> <span>{row.black ?? ''}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
          <p className="chess-sides">{sidesText(state.mode)}</p>
          <p className="chess-status">{statusText(state)}</p>
        </div>
      </div>

      <p className="chess-eval-text">
        {TEXT.evalLabel} <strong>{evalText}</strong>
      </p>

      <div className="chess-controls" role="group" aria-label="Game controls">
        {MODES.map((entry) => (
          <button
            key={entry.mode}
            type="button"
            className="btn"
            aria-pressed={state.mode === entry.mode}
            onClick={() => dispatch({ type: 'mode', mode: entry.mode })}
          >
            {entry.label}
          </button>
        ))}
        <button type="button" className="btn" onClick={() => dispatch({ type: 'new-game' })}>
          New game
        </button>
        {/*
          A control that has nothing to do is marked aria-disabled, not disabled.
          A disabled control drops keyboard focus to the top of the page.
          The reducer ignores the press.
        */}
        <button
          type="button"
          className="btn"
          ref={pauseRef}
          aria-pressed={state.paused}
          aria-disabled={over || state.failed}
          onClick={() => dispatch({ type: 'toggle-pause' })}
        >
          Pause
        </button>
        <button
          type="button"
          className="btn"
          aria-disabled={over || state.failed || state.stepping}
          onClick={() => dispatch({ type: 'step' })}
        >
          Step
        </button>
        <button type="button" className="btn" onClick={() => dispatch({ type: 'flip' })}>
          Flip
        </button>
      </div>

      <div className="chess-options">
        <div className="chess-depth" role="radiogroup" aria-labelledby={`${id}-depth`}>
          <span id={`${id}-depth`}>Depth</span>
          {DEPTHS.map((value) => (
            <label key={value}>
              <input
                type="radio"
                name={`${id}-depth`}
                value={value}
                checked={state.depth === value}
                onChange={() => dispatch({ type: 'depth', depth: value })}
              />
              {value}
            </label>
          ))}
        </div>

        <form className="chess-typed" onSubmit={submitTyped}>
          <label htmlFor={`${id}-move`}>Move</label>
          <input
            id={`${id}-move`}
            className="field"
            type="text"
            value={typed}
            maxLength={10}
            size={8}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="Nf3"
            // Read-only, not disabled: focus stays here while the engine answers a typed move.
            readOnly={!canMove}
            aria-invalid={typedIllegal}
            aria-describedby={typedIllegal ? `${id}-illegal` : undefined}
            onChange={(event) => {
              setTyped(event.target.value);
              setTypedIllegal(false);
            }}
          />
          <button type="submit" className="btn" aria-disabled={!canMove}>
            Play
          </button>
          {typedIllegal && (
            <span className="chess-illegal" id={`${id}-illegal`}>
              {TEXT.illegal}
            </span>
          )}
        </form>
      </div>
    </div>
  );
}
