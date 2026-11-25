/*
 * Game state for the chess demo: a reducer and the pure helpers around it.
 * No React and no DOM in this file. chess.js is the only judge of what is legal.
 */
import { Chess, DEFAULT_POSITION, type Color, type PieceSymbol, type Square } from 'chess.js';
import { TEXT } from './copy';
import { MATE, MATE_BOUND, MAX_DEPTH, MIN_DEPTH } from './engine';

/** Who the visitor is: a spectator, or one of the two players. */
export type Mode = 'watch' | 'white' | 'black';
export type Outcome = 'white-wins' | 'black-wins' | 'draw';

/** One move that has been played, with what the board and the announcer need. */
export interface PlayedMove {
  san: string;
  from: Square;
  to: Square;
  color: Color;
  piece: PieceSymbol;
  captured?: PieceSymbol;
  promotion?: PieceSymbol;
  castle?: 'kingside' | 'queenside';
  check: boolean;
  /** Position before and after the move. */
  before: string;
  after: string;
  /** chess.js hash of the position after the move. */
  hash: string;
}

export interface GameState {
  fen: string;
  /** Moves so far in standard notation. */
  sans: string[];
  /** Hash of every position so far, the first one included. Used to spot repetition. */
  hashes: string[];
  last: PlayedMove | null;
  outcome: Outcome | null;
  /** Demo engine evaluation in centipawns. Positive is good for White. */
  evalCp: number;
  mode: Mode;
  paused: boolean;
  /** True while a single engine move asked for with Step is on its way. */
  stepping: boolean;
  depth: number;
  flipped: boolean;
  selected: Square | null;
  failed: boolean;
}

export type Action =
  | { type: 'new-game' }
  | { type: 'mode'; mode: Mode }
  | { type: 'toggle-pause' }
  | { type: 'auto-pause' }
  | { type: 'step' }
  | { type: 'depth'; depth: number }
  | { type: 'flip' }
  | { type: 'select'; square: Square | null }
  | { type: 'played'; move: PlayedMove; score?: number }
  | { type: 'failed' };

export const DEFAULT_DEPTH = 3;

const COLOUR_NAME: Record<Color, string> = { w: 'white', b: 'black' };
const PIECE_NAME: Record<PieceSymbol, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};
const FILES = 'abcdefgh';

function startHash(): string {
  return new Chess().hash();
}

export function initialState(): GameState {
  return {
    fen: DEFAULT_POSITION,
    sans: [],
    hashes: [startHash()],
    last: null,
    outcome: null,
    evalCp: 0,
    mode: 'watch',
    paused: false,
    stepping: false,
    depth: DEFAULT_DEPTH,
    flipped: false,
    selected: null,
    failed: false,
  };
}

/** The side to move in a FEN string. */
export function turnOf(fen: string): Color {
  return fen.split(' ')[1] === 'b' ? 'b' : 'w';
}

/**
 * Try a move in a position. The input is standard notation ("Nf3") or two squares.
 * Returns null when the move is not legal. Input is untrusted: chess.js parses and checks it.
 */
export function playMove(
  fen: string,
  input: string | { from: string; to: string; promotion?: string },
): PlayedMove | null {
  const chess = new Chess(fen);
  let move;
  try {
    move = chess.move(typeof input === 'string' ? input.trim().slice(0, 10) : input);
  } catch {
    return null;
  }
  const played: PlayedMove = {
    san: move.san,
    from: move.from,
    to: move.to,
    color: move.color,
    piece: move.piece,
    check: chess.isCheck(),
    before: fen,
    after: chess.fen(),
    hash: chess.hash(),
  };
  if (move.captured) played.captured = move.captured;
  if (move.promotion) played.promotion = move.promotion;
  if (move.isKingsideCastle()) played.castle = 'kingside';
  if (move.isQueensideCastle()) played.castle = 'queenside';
  return played;
}

/** Legal destination squares for the piece on a square. */
export function targetsFrom(fen: string, square: Square): Square[] {
  return new Chess(fen).moves({ square, verbose: true }).map((move) => move.to);
}

/**
 * Has the game ended? `hashes` holds every position so far, the current one last.
 * A position that has come up three times is a draw.
 */
export function outcomeOf(fen: string, hashes: readonly string[]): Outcome | null {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) return chess.turn() === 'w' ? 'black-wins' : 'white-wins';
  if (chess.isStalemate() || chess.isInsufficientMaterial() || chess.isDrawByFiftyMoves()) return 'draw';
  const current = hashes[hashes.length - 1];
  if (current !== undefined && hashes.filter((hash) => hash === current).length >= 3) return 'draw';
  return null;
}

function humanColour(mode: Mode): Color | null {
  if (mode === 'white') return 'w';
  if (mode === 'black') return 'b';
  return null;
}

/** True when the engine should be choosing a move now. */
export function engineToMove(state: GameState): boolean {
  if (state.failed || state.outcome) return false;
  if (state.stepping) return true;
  return !state.paused && turnOf(state.fen) !== humanColour(state.mode);
}

/** True when the visitor may move a piece now. */
export function humanToMove(state: GameState): boolean {
  if (state.failed || state.outcome || state.stepping) return false;
  return turnOf(state.fen) === humanColour(state.mode);
}

function clampDepth(depth: number): number {
  const whole = Number.isFinite(depth) ? Math.floor(depth) : DEFAULT_DEPTH;
  return Math.min(MAX_DEPTH, Math.max(MIN_DEPTH, whole));
}

export function reducer(state: GameState, action: Action): GameState {
  switch (action.type) {
    case 'new-game':
      return {
        ...initialState(),
        mode: state.mode,
        depth: state.depth,
        flipped: state.flipped,
      };
    case 'mode':
      return {
        ...state,
        mode: action.mode,
        paused: false,
        stepping: false,
        selected: null,
        // Sit behind your own pieces. Watching keeps the current view.
        flipped: action.mode === 'watch' ? state.flipped : action.mode === 'black',
      };
    // Pause and Step stay focusable when they have nothing to do, so the guards live here.
    case 'toggle-pause':
      if (state.outcome || state.failed) return state;
      return { ...state, paused: !state.paused, stepping: false };
    case 'auto-pause':
      // Only a game the engine plays against itself runs unattended.
      if (state.mode !== 'watch' || state.paused || state.outcome || state.failed) return state;
      return { ...state, paused: true, stepping: false };
    case 'step':
      if (state.outcome || state.failed || state.stepping) return state;
      return { ...state, paused: true, stepping: true, selected: null };
    case 'depth':
      return { ...state, depth: clampDepth(action.depth) };
    case 'flip':
      return { ...state, flipped: !state.flipped };
    case 'select':
      return { ...state, selected: action.square };
    case 'played': {
      // A late reply to a position that has since changed is dropped.
      if (state.outcome || state.failed || action.move.before !== state.fen) return state;
      const hashes = [...state.hashes, action.move.hash];
      const outcome = outcomeOf(action.move.after, hashes);
      let evalCp = action.score ?? state.evalCp;
      if (outcome === 'white-wins') evalCp = MATE;
      if (outcome === 'black-wins') evalCp = -MATE;
      if (outcome === 'draw') evalCp = 0;
      return {
        ...state,
        fen: action.move.after,
        sans: [...state.sans, action.move.san],
        hashes,
        last: action.move,
        outcome,
        evalCp,
        stepping: false,
        selected: null,
      };
    }
    case 'failed':
      return { ...state, failed: true, stepping: false, selected: null };
  }
}

/** Accessible name of a square, for example "e4, white pawn" or "e5, empty". */
export function squareLabel(square: Square, piece: { color: Color; type: PieceSymbol } | null | undefined): string {
  return `${square}, ${piece ? pieceName(piece) : 'empty'}`;
}

export function pieceName(piece: { color: Color; type: PieceSymbol }): string {
  return `${COLOUR_NAME[piece.color]} ${PIECE_NAME[piece.type]}`;
}

export function outcomeText(outcome: Outcome): string {
  if (outcome === 'white-wins') return TEXT.whiteWins;
  if (outcome === 'black-wins') return TEXT.blackWins;
  return TEXT.draw;
}

/** One spoken sentence for a move, with the result of the game when it ends there. */
export function describeMove(move: PlayedMove, outcome: Outcome | null): string {
  const side = COLOUR_NAME[move.color];
  const mover = side.charAt(0).toUpperCase() + side.slice(1);
  let text: string;
  if (move.castle) {
    text = `${mover} castles ${move.castle}.`;
  } else {
    const takes = move.captured ? `, takes ${PIECE_NAME[move.captured]}` : '';
    const promotes = move.promotion ? `, promotes to ${PIECE_NAME[move.promotion]}` : '';
    text = `${mover} ${PIECE_NAME[move.piece]} ${move.from} to ${move.to}${takes}${promotes}.`;
  }
  if (outcome) return `${text} ${outcomeText(outcome)}`;
  return move.check ? `${text} Check.` : text;
}

/** The line under the move list that says what is happening. */
export function statusText(state: GameState): string {
  if (state.failed) return TEXT.stopped;
  if (state.outcome) return outcomeText(state.outcome);
  if (state.stepping) return TEXT.thinking;
  if (state.paused) return TEXT.paused;
  if (state.mode === 'watch') return TEXT.watching;
  return humanToMove(state) ? TEXT.yourMove : TEXT.thinking;
}

export function sidesText(mode: Mode): string {
  const white = mode === 'white' ? 'you' : 'engine';
  const black = mode === 'black' ? 'you' : 'engine';
  return `White: ${white}. Black: ${black}.`;
}

/** Scores closer to zero than this many centipawns read as level. */
const LEVEL_BAND = 20;

/** The text twin of the evaluation bar: a signed number in pawns and a verdict. */
export function formatEval(centipawns: number): { value: string; verdict: string } {
  const size = Math.abs(centipawns);
  const verdict =
    centipawns >= LEVEL_BAND ? TEXT.whiteBetter : centipawns <= -LEVEL_BAND ? TEXT.blackBetter : TEXT.level;
  if (size >= MATE_BOUND) {
    const moves = Math.max(1, Math.ceil((MATE - size) / 2));
    return { value: `mate in ${moves}`, verdict };
  }
  const pawns = (size / 100).toFixed(1);
  const sign = pawns === '0.0' ? '' : centipawns > 0 ? '+' : '-';
  return { value: `${sign}${pawns}`, verdict };
}

/** Share of the evaluation bar that belongs to White, from 0.04 to 0.96. */
export function evalShare(centipawns: number): number {
  const share = 1 / (1 + Math.exp(-centipawns / 300));
  return Math.min(0.96, Math.max(0.04, share));
}

/** Pair the moves up for the move list: one row per full move. */
export function moveRows(sans: readonly string[]): { white: string; black?: string }[] {
  const rows: { white: string; black?: string }[] = [];
  for (let index = 0; index < sans.length; index += 2) {
    const white = sans[index];
    const black = sans[index + 1];
    if (white === undefined) break;
    rows.push(black === undefined ? { white } : { white, black });
  }
  return rows;
}

function squareAt(file: number, rank: number): Square {
  return `${FILES.charAt(file)}${rank + 1}` as Square;
}

/** The 64 squares as the viewer sees them, top row first. White sits at the bottom unless flipped. */
export function viewSquares(flipped: boolean): Square[][] {
  const rows: Square[][] = [];
  for (let row = 0; row < 8; row += 1) {
    const squares: Square[] = [];
    for (let column = 0; column < 8; column += 1) {
      squares.push(flipped ? squareAt(7 - column, row) : squareAt(column, 7 - row));
    }
    rows.push(squares);
  }
  return rows;
}

/** Column and row of a square in the view, each from 0 to 7. */
export function viewPosition(square: Square, flipped: boolean): { column: number; row: number } {
  const file = FILES.indexOf(square.charAt(0));
  const rank = Number(square.charAt(1)) - 1;
  return flipped ? { column: 7 - file, row: rank } : { column: file, row: 7 - rank };
}

/** The square one step away in the direction of an arrow key. Stays put at the edge of the board. */
export function stepSquare(square: Square, key: string, flipped: boolean): Square {
  const { column, row } = viewPosition(square, flipped);
  let nextColumn = column;
  let nextRow = row;
  if (key === 'ArrowLeft') nextColumn -= 1;
  else if (key === 'ArrowRight') nextColumn += 1;
  else if (key === 'ArrowUp') nextRow -= 1;
  else if (key === 'ArrowDown') nextRow += 1;
  else return square;
  if (nextColumn < 0 || nextColumn > 7 || nextRow < 0 || nextRow > 7) return square;
  return viewSquares(flipped)[nextRow]?.[nextColumn] ?? square;
}
