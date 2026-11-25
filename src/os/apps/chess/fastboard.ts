/*
 * A thin adapter over chess.js for the search.
 *
 * The public chess.js calls write notation for every move they return. That is fine for
 * the board on screen and far too slow for a search. chess.js also keeps a quick move
 * generator and a make and undo pair on each instance. They are not part of its public
 * interface, so this file is the only place that reaches for them. fastboard.test.ts
 * checks them against the public interface: a chess.js update that changes them fails
 * the unit tests, and search() confirms its final move through the public interface.
 */
import type { Chess, Color, PieceSymbol, Square } from 'chess.js';

/** A move as chess.js stores it. Squares are 0x88 indexes: a8 is 0, h1 is 119. */
export interface RawMove {
  color: Color;
  from: number;
  to: number;
  piece: PieceSymbol;
  captured?: PieceSymbol;
  promotion?: PieceSymbol;
  flags: number;
  /** Set by the search when it sorts moves. chess.js ignores it. */
  order?: number;
}

export interface RawPiece {
  type: PieceSymbol;
  color: Color;
}

export interface FastBoard {
  /** 128 entries, 0x88 layout. */
  _board: readonly (RawPiece | undefined)[];
  /** With legal set to false the list may hold moves that leave the king attacked. */
  _moves(options: { legal: boolean }): RawMove[];
  _makeMove(move: RawMove): void;
  _undoMove(): RawMove | null;
  _isKingAttacked(color: Color): boolean;
}

export function fastBoard(chess: Chess): FastBoard {
  const candidate = chess as unknown as Partial<FastBoard>;
  if (
    !Array.isArray(candidate._board) ||
    typeof candidate._moves !== 'function' ||
    typeof candidate._makeMove !== 'function' ||
    typeof candidate._undoMove !== 'function' ||
    typeof candidate._isKingAttacked !== 'function'
  ) {
    throw new Error('This version of chess.js does not offer the quick move generator.');
  }
  return candidate as FastBoard;
}

const FILES = 'abcdefgh';

/** The name of a 0x88 index, for example 0 gives "a8". */
export function squareName(index: number): Square {
  return `${FILES.charAt(index & 7)}${8 - (index >> 4)}` as Square;
}
