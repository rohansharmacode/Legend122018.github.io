// @vitest-environment node
import { Chess, DEFAULT_POSITION } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { TEXT } from './copy';
import { MATE } from './engine';
import {
  describeMove,
  engineToMove,
  evalShare,
  formatEval,
  humanToMove,
  initialState,
  moveRows,
  outcomeOf,
  playMove,
  reducer,
  sidesText,
  squareLabel,
  statusText,
  stepSquare,
  targetsFrom,
  turnOf,
  viewSquares,
  type Action,
  type GameState,
} from './state';

/** Apply moves in standard notation through the reducer, as the app does. */
function play(state: GameState, ...sans: string[]): GameState {
  return sans.reduce((current, san) => {
    const move = playMove(current.fen, san);
    if (!move) throw new Error(`${san} is not legal in ${current.fen}`);
    return reducer(current, { type: 'played', move });
  }, state);
}

function run(state: GameState, ...actions: Action[]): GameState {
  return actions.reduce(reducer, state);
}

describe('playMove', () => {
  it('accepts standard notation', () => {
    const move = playMove(DEFAULT_POSITION, 'Nf3');
    expect(move).toMatchObject({ san: 'Nf3', from: 'g1', to: 'f3', color: 'w', piece: 'n', check: false });
    expect(move?.before).toBe(DEFAULT_POSITION);
    expect(turnOf(move?.after ?? '')).toBe('b');
  });

  it('accepts two squares, with a spare promotion piece', () => {
    expect(playMove(DEFAULT_POSITION, { from: 'e2', to: 'e4', promotion: 'q' })?.san).toBe('e4');
  });

  it('promotes to the piece asked for', () => {
    const fen = '8/P6k/8/8/8/8/8/K7 w - - 0 1';
    expect(playMove(fen, { from: 'a7', to: 'a8', promotion: 'q' })).toMatchObject({ san: 'a8=Q', promotion: 'q' });
    expect(playMove(fen, 'a8=N')).toMatchObject({ promotion: 'n' });
  });

  it('marks captures, checks and castling', () => {
    expect(playMove('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1', 'Rxd5')).toMatchObject({ captured: 'q' });
    expect(playMove('4k3/8/8/8/8/8/8/R3K3 w Q - 0 1', 'Ra8+')).toMatchObject({ check: true });
    expect(playMove('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'O-O')).toMatchObject({ castle: 'kingside' });
    expect(playMove('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'O-O-O')).toMatchObject({ castle: 'queenside' });
  });

  it.each(['Ke2', 'e5', 'Qh5', 'banana', '', '   ', '<script>', 'e4'.repeat(40)])(
    'returns null for input that is not a legal move: %j',
    (input) => {
      expect(playMove(DEFAULT_POSITION, input)).toBeNull();
    },
  );

  it('returns null for a piece that cannot go there', () => {
    expect(playMove(DEFAULT_POSITION, { from: 'e2', to: 'e5' })).toBeNull();
    expect(playMove(DEFAULT_POSITION, { from: 'e7', to: 'e5' })).toBeNull();
  });
});

describe('targetsFrom', () => {
  it('lists where a piece may go', () => {
    expect(targetsFrom(DEFAULT_POSITION, 'g1').sort()).toEqual(['f3', 'h3']);
    expect(targetsFrom(DEFAULT_POSITION, 'a1')).toEqual([]);
  });
});

describe('outcomeOf', () => {
  it('is null while the game goes on', () => {
    expect(outcomeOf(DEFAULT_POSITION, [])).toBeNull();
  });

  it('names the winner of a checkmate', () => {
    expect(outcomeOf('R5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1', [])).toBe('white-wins');
    expect(outcomeOf('6k1/5ppp/8/8/8/8/5PPP/r5K1 w - - 0 1', [])).toBe('black-wins');
  });

  it('calls stalemate, bare kings and the fifty-move rule a draw', () => {
    expect(outcomeOf('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', [])).toBe('draw');
    expect(outcomeOf('4k3/8/8/8/8/8/8/4K3 w - - 0 1', [])).toBe('draw');
    expect(outcomeOf('4k3/8/8/8/8/8/8/R3K3 w - - 100 80', [])).toBe('draw');
  });

  it('calls a position seen three times a draw', () => {
    expect(outcomeOf(DEFAULT_POSITION, ['x', 'y', 'x', 'y'])).toBeNull();
    expect(outcomeOf(DEFAULT_POSITION, ['x', 'y', 'x', 'y', 'x'])).toBe('draw');
  });
});

describe('reducer', () => {
  it('starts as a game the engine plays against itself', () => {
    const state = initialState();
    expect(state).toMatchObject({ mode: 'watch', paused: false, sans: [], outcome: null, evalCp: 0 });
    expect(state.hashes).toEqual([new Chess().hash()]);
    expect(engineToMove(state)).toBe(true);
    expect(humanToMove(state)).toBe(false);
  });

  it('records a move', () => {
    const state = play(initialState(), 'e4', 'e5');
    expect(state.sans).toEqual(['e4', 'e5']);
    expect(state.hashes).toHaveLength(3);
    expect(state.last).toMatchObject({ from: 'e7', to: 'e5' });
    expect(turnOf(state.fen)).toBe('w');
  });

  it('keeps the score of the engine, read from the side of White', () => {
    const move = playMove(DEFAULT_POSITION, 'e4');
    if (!move) throw new Error('e4 should be legal');
    expect(reducer(initialState(), { type: 'played', move, score: 35 }).evalCp).toBe(35);
    expect(reducer({ ...initialState(), evalCp: 12 }, { type: 'played', move }).evalCp).toBe(12);
  });

  it('drops a late reply to a position that has changed', () => {
    const stale = playMove(DEFAULT_POSITION, 'd4');
    if (!stale) throw new Error('d4 should be legal');
    const state = play(initialState(), 'e4');
    expect(reducer(state, { type: 'played', move: stale })).toBe(state);
  });

  it('ends the game on checkmate and stops both sides', () => {
    const state = play({ ...initialState(), mode: 'white' }, 'f3', 'e5', 'g4', 'Qh4#');
    expect(state.outcome).toBe('black-wins');
    expect(state.evalCp).toBe(-MATE);
    expect(engineToMove(state)).toBe(false);
    expect(humanToMove(state)).toBe(false);
    expect(statusText(state)).toBe('Checkmate. Black wins.');
    const move = playMove(DEFAULT_POSITION, 'e4');
    if (!move) throw new Error('e4 should be legal');
    expect(reducer(state, { type: 'played', move })).toBe(state);
  });

  it('ends the game when a position comes up for the third time', () => {
    const shuffle = ['Nf3', 'Nf6', 'Ng1', 'Ng8'];
    const state = play(initialState(), ...shuffle, ...shuffle);
    expect(state.outcome).toBe('draw');
    expect(state.evalCp).toBe(0);
    expect(statusText(state)).toBe('Draw.');
  });

  it('lets the visitor take either side at any move', () => {
    let state = play(initialState(), 'e4');
    state = reducer(state, { type: 'mode', mode: 'black' });
    expect(state).toMatchObject({ mode: 'black', flipped: true, paused: false });
    expect(humanToMove(state)).toBe(true);
    expect(engineToMove(state)).toBe(false);
    expect(statusText(state)).toBe(TEXT.yourMove);

    state = reducer(state, { type: 'mode', mode: 'white' });
    expect(state.flipped).toBe(false);
    expect(humanToMove(state)).toBe(false);
    expect(engineToMove(state)).toBe(true);
    expect(statusText(state)).toBe(TEXT.thinking);

    state = reducer(state, { type: 'mode', mode: 'watch' });
    expect(engineToMove(state)).toBe(true);
    expect(statusText(state)).toBe(TEXT.watching);
  });

  it('pauses and resumes', () => {
    let state = reducer(initialState(), { type: 'toggle-pause' });
    expect(state.paused).toBe(true);
    expect(engineToMove(state)).toBe(false);
    expect(statusText(state)).toBe(TEXT.paused);
    state = reducer(state, { type: 'toggle-pause' });
    expect(engineToMove(state)).toBe(true);
  });

  it('pauses by itself only while the engine plays both sides', () => {
    expect(reducer(initialState(), { type: 'auto-pause' }).paused).toBe(true);
    const playing = { ...initialState(), mode: 'white' as const };
    expect(reducer(playing, { type: 'auto-pause' })).toBe(playing);
    const paused = { ...initialState(), paused: true };
    expect(reducer(paused, { type: 'auto-pause' })).toBe(paused);
  });

  it('steps one engine move and stays paused', () => {
    let state = reducer(initialState(), { type: 'step' });
    expect(state).toMatchObject({ paused: true, stepping: true });
    expect(engineToMove(state)).toBe(true);
    expect(statusText(state)).toBe(TEXT.thinking);
    state = play(state, 'e4');
    expect(state).toMatchObject({ paused: true, stepping: false });
    expect(engineToMove(state)).toBe(false);
  });

  it('ignores Pause and Step once the game is over or the engine has stopped', () => {
    const over = play(initialState(), 'f3', 'e5', 'g4', 'Qh4#');
    expect(reducer(over, { type: 'toggle-pause' })).toBe(over);
    expect(reducer(over, { type: 'step' })).toBe(over);
    const failed = reducer(initialState(), { type: 'failed' });
    expect(reducer(failed, { type: 'toggle-pause' })).toBe(failed);
    expect(reducer(failed, { type: 'step' })).toBe(failed);
  });

  it('ignores a second Step while one is on its way', () => {
    const stepping = reducer(initialState(), { type: 'step' });
    expect(reducer(stepping, { type: 'step' })).toBe(stepping);
  });

  it('lets a step play for the visitor, who cannot move meanwhile', () => {
    const state = run({ ...initialState(), mode: 'white' }, { type: 'step' });
    expect(engineToMove(state)).toBe(true);
    expect(humanToMove(state)).toBe(false);
  });

  it('clamps the depth', () => {
    expect(reducer(initialState(), { type: 'depth', depth: 4 }).depth).toBe(4);
    expect(reducer(initialState(), { type: 'depth', depth: 9 }).depth).toBe(4);
    expect(reducer(initialState(), { type: 'depth', depth: 0 }).depth).toBe(1);
    expect(reducer(initialState(), { type: 'depth', depth: Number.NaN }).depth).toBe(3);
  });

  it('flips the board and selects squares', () => {
    const state = run(initialState(), { type: 'flip' }, { type: 'select', square: 'e2' });
    expect(state).toMatchObject({ flipped: true, selected: 'e2' });
    expect(play(state, 'e4').selected).toBeNull();
  });

  it('starts a new game and keeps the settings', () => {
    const before = run(
      play({ ...initialState(), mode: 'black' }, 'e4', 'e5'),
      { type: 'depth', depth: 2 },
      { type: 'flip' },
      { type: 'failed' },
    );
    const state = reducer(before, { type: 'new-game' });
    expect(state).toMatchObject({
      fen: DEFAULT_POSITION,
      sans: [],
      last: null,
      mode: 'black',
      depth: 2,
      flipped: before.flipped,
      failed: false,
      paused: false,
    });
    expect(state.hashes).toHaveLength(1);
  });

  it('stops everything when the engine fails', () => {
    const state = reducer(initialState(), { type: 'failed' });
    expect(engineToMove(state)).toBe(false);
    expect(humanToMove({ ...state, mode: 'white' })).toBe(false);
    expect(statusText(state)).toBe(TEXT.stopped);
  });
});

describe('words', () => {
  it('names squares', () => {
    expect(squareLabel('e4', { color: 'w', type: 'p' })).toBe('e4, white pawn');
    expect(squareLabel('d8', { color: 'b', type: 'q' })).toBe('d8, black queen');
    expect(squareLabel('e5', null)).toBe('e5, empty');
    expect(squareLabel('e5', undefined)).toBe('e5, empty');
  });

  it('describes moves for the announcer', () => {
    const say = (fen: string, san: string) => {
      const move = playMove(fen, san);
      if (!move) throw new Error(`${san} is not legal`);
      return describeMove(move, outcomeOf(move.after, []));
    };
    expect(say(DEFAULT_POSITION, 'Nf3')).toBe('White knight g1 to f3.');
    expect(say('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1', 'Rxd5')).toBe('White rook d1 to d5, takes queen.');
    expect(say('4k3/8/8/8/8/8/8/R3K3 w Q - 0 1', 'Ra8+')).toBe('White rook a1 to a8. Check.');
    expect(say('r3k3/8/8/8/8/8/8/4K3 b q - 0 1', 'O-O-O')).toBe('Black castles queenside.');
    expect(say('8/P6k/8/8/8/8/8/K7 w - - 0 1', 'a8=Q')).toBe('White pawn a7 to a8, promotes to queen.');
    expect(say('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'Ra8#')).toBe(
      'White rook a1 to a8. Checkmate. White wins.',
    );
    expect(say('7k/8/6K1/8/8/8/5Q2/8 w - - 0 1', 'Qf7')).toBe('White queen f2 to f7. Draw.');
  });

  it('says who plays which side', () => {
    expect(sidesText('watch')).toBe('White: engine. Black: engine.');
    expect(sidesText('white')).toBe('White: you. Black: engine.');
    expect(sidesText('black')).toBe('White: engine. Black: you.');
  });

  it('gives the evaluation as a signed number and a verdict', () => {
    expect(formatEval(0)).toEqual({ value: '0.0', verdict: 'Level' });
    expect(formatEval(4)).toEqual({ value: '0.0', verdict: 'Level' });
    expect(formatEval(-12)).toEqual({ value: '-0.1', verdict: 'Level' });
    expect(formatEval(30)).toEqual({ value: '+0.3', verdict: 'White is better' });
    expect(formatEval(-145)).toEqual({ value: '-1.4', verdict: 'Black is better' });
    expect(formatEval(915)).toEqual({ value: '+9.2', verdict: 'White is better' });
  });

  it('gives a forced mate in moves', () => {
    expect(formatEval(MATE - 1)).toEqual({ value: 'mate in 1', verdict: 'White is better' });
    expect(formatEval(MATE - 3)).toEqual({ value: 'mate in 2', verdict: 'White is better' });
    expect(formatEval(-(MATE - 2))).toEqual({ value: 'mate in 1', verdict: 'Black is better' });
    expect(formatEval(-(MATE - 4))).toEqual({ value: 'mate in 2', verdict: 'Black is better' });
  });

  it('keeps the evaluation bar inside its frame', () => {
    expect(evalShare(0)).toBe(0.5);
    expect(evalShare(200)).toBeGreaterThan(0.5);
    expect(evalShare(-200)).toBeLessThan(0.5);
    expect(evalShare(MATE)).toBe(0.96);
    expect(evalShare(-MATE)).toBe(0.04);
  });

  it('pairs moves for the move list', () => {
    expect(moveRows([])).toEqual([]);
    expect(moveRows(['e4'])).toEqual([{ white: 'e4' }]);
    expect(moveRows(['e4', 'e5', 'Nf3'])).toEqual([{ white: 'e4', black: 'e5' }, { white: 'Nf3' }]);
  });
});

describe('board geometry', () => {
  it('puts White at the bottom, or Black when flipped', () => {
    const plain = viewSquares(false);
    expect(plain[0]?.[0]).toBe('a8');
    expect(plain[7]?.[7]).toBe('h1');
    const flipped = viewSquares(true);
    expect(flipped[0]?.[0]).toBe('h1');
    expect(flipped[7]?.[7]).toBe('a8');
    expect(new Set(plain.flat()).size).toBe(64);
    expect(new Set(flipped.flat())).toEqual(new Set(plain.flat()));
  });

  it('moves with the arrow keys as the viewer sees the board', () => {
    expect(stepSquare('e2', 'ArrowUp', false)).toBe('e3');
    expect(stepSquare('e2', 'ArrowDown', false)).toBe('e1');
    expect(stepSquare('e2', 'ArrowLeft', false)).toBe('d2');
    expect(stepSquare('e2', 'ArrowRight', false)).toBe('f2');
    expect(stepSquare('e2', 'ArrowUp', true)).toBe('e1');
    expect(stepSquare('e2', 'ArrowDown', true)).toBe('e3');
    expect(stepSquare('e2', 'ArrowLeft', true)).toBe('f2');
    expect(stepSquare('e2', 'ArrowRight', true)).toBe('d2');
  });

  it('stays on the board at the edges and ignores other keys', () => {
    expect(stepSquare('a1', 'ArrowLeft', false)).toBe('a1');
    expect(stepSquare('a1', 'ArrowDown', false)).toBe('a1');
    expect(stepSquare('h8', 'ArrowRight', false)).toBe('h8');
    expect(stepSquare('h8', 'ArrowUp', false)).toBe('h8');
    expect(stepSquare('a1', 'ArrowRight', true)).toBe('a1');
    expect(stepSquare('e4', 'Tab', false)).toBe('e4');
  });
});
