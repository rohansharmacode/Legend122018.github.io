// @vitest-environment node
import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { fastBoard, squareName } from './fastboard';

/** Positions with castling, en passant, promotion, a pin and a check. */
const POSITIONS = [
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
  'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3',
  '8/P6k/8/8/8/8/6p1/K7 b - - 0 1',
  '4k3/8/8/8/4r3/8/4B3/4K3 w - - 0 1',
  '4k3/8/8/8/8/8/4r3/4K3 w - - 0 1',
];

function publicMoves(chess: Chess): string[] {
  return chess
    .moves({ verbose: true })
    .map((move) => `${move.from}${move.to}${move.promotion ?? ''}`)
    .sort();
}

function fastMoves(chess: Chess): string[] {
  const board = fastBoard(chess);
  const mover = chess.turn();
  const legal: string[] = [];
  for (const move of board._moves({ legal: false })) {
    board._makeMove(move);
    if (!board._isKingAttacked(mover)) {
      legal.push(`${squareName(move.from)}${squareName(move.to)}${move.promotion ?? ''}`);
    }
    board._undoMove();
  }
  return legal.sort();
}

describe('fastBoard', () => {
  it.each(POSITIONS)('finds the same legal moves as the public interface: %s', (fen) => {
    const chess = new Chess(fen);
    expect(fastMoves(chess)).toEqual(publicMoves(chess));
  });

  it.each(POSITIONS)('leaves the position as it found it: %s', (fen) => {
    const chess = new Chess(fen);
    const hash = chess.hash();
    fastMoves(chess);
    expect(chess.fen()).toBe(fen);
    expect(chess.hash()).toBe(hash);
  });

  it('names 0x88 squares', () => {
    expect(squareName(0)).toBe('a8');
    expect(squareName(7)).toBe('h8');
    expect(squareName(112)).toBe('a1');
    expect(squareName(119)).toBe('h1');
    expect(squareName(68)).toBe('e4');
  });

  it('refuses an object without the quick move generator', () => {
    expect(() => fastBoard({} as Chess)).toThrow(/quick move generator/);
  });
});
