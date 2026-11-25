// @vitest-environment node
import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { MATE, MATE_BOUND, MAX_DEPTH, evaluate, search } from './engine';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
/** A busy middlegame with many captures on offer. */
const BUSY = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';

/** A small repeatable random source, so a failing game can be replayed. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function isLegal(fen: string, san: string | undefined): boolean {
  return san !== undefined && new Chess(fen).moves().includes(san);
}

describe('evaluate', () => {
  it('scores the starting position as level', () => {
    expect(evaluate(new Chess())).toBe(0);
  });

  it('scores a mirrored position as level', () => {
    expect(evaluate(new Chess('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/2N5/PPPP1PPP/R1BQKBNR w KQkq - 0 3'))).toBe(0);
  });

  it('counts material from the point of view of White', () => {
    const noBlackQueen = 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const noWhiteRook = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/1NBQKBNR w Kkq - 0 1';
    expect(evaluate(new Chess(noBlackQueen))).toBeGreaterThan(800);
    expect(evaluate(new Chess(noWhiteRook))).toBeLessThan(-400);
  });

  it('likes a knight in the centre more than one on the rim', () => {
    const centre = evaluate(new Chess('4k3/8/8/8/4N3/8/8/4K3 w - - 0 1'));
    const rim = evaluate(new Chess('4k3/8/8/8/N7/8/8/4K3 w - - 0 1'));
    expect(centre).toBeGreaterThan(rim);
  });
});

describe('search', () => {
  it.each([1, 2, 3, 4])('finds mate in one for White at depth %i', (depth) => {
    const result = search('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', { depth });
    expect(result.move?.san).toBe('Ra8#');
    expect(result.score).toBe(MATE - 1);
  });

  it.each([1, 2, 3, 4])('finds mate in one for Black at depth %i', (depth) => {
    const result = search('6k1/5ppp/8/8/8/8/r4PPP/6K1 b - - 0 1', { depth });
    expect(result.move?.san).toBe('Ra1#');
    expect(result.score).toBeGreaterThan(MATE_BOUND);
  });

  it('finds a mate in two', () => {
    // Two rooks: one cuts off the seventh rank, the other mates on the eighth.
    const fen = '7k/8/8/8/8/8/R7/1R4K1 w - - 0 1';
    const result = search(fen, { depth: 3 });
    expect(result.score).toBe(MATE - 3);
    const chess = new Chess(fen);
    chess.move(result.move?.san ?? '');
    const reply = search(chess.fen(), { depth: 2 });
    chess.move(reply.move?.san ?? '');
    const finish = search(chess.fen(), { depth: 1 });
    chess.move(finish.move?.san ?? '');
    expect(chess.isCheckmate()).toBe(true);
  });

  it.each([1, 2, 3])('takes a free queen with White at depth %i', (depth) => {
    const result = search('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1', { depth });
    expect(result.move?.san).toBe('Rxd5');
    expect(result.score).toBeGreaterThan(300);
  });

  it.each([1, 2, 3])('takes a free queen with Black at depth %i', (depth) => {
    const result = search('3rk3/8/8/8/3Q4/8/8/4K3 b - - 0 1', { depth });
    expect(result.move?.san).toBe('Rxd4');
  });

  it('does not take a defended pawn with its queen', () => {
    // The pawn on d5 is guarded by the pawn on e6.
    const result = search('4k3/8/4p3/3p4/8/8/8/3QK3 w - - 0 1', { depth: 1 });
    expect(result.move?.san).not.toBe('Qxd5');
  });

  it.each([1, 2, 3, 4])('promotes a pawn at once at depth %i', (depth) => {
    const result = search('8/P6k/8/8/8/8/8/K7 w - - 0 1', { depth });
    expect(result.move).toMatchObject({ from: 'a7', to: 'a8', promotion: 'q' });
  });

  it('gets out of check with a legal move', () => {
    const fen = '4k3/8/8/8/8/8/4r3/4K3 w - - 0 1';
    const result = search(fen, { depth: 2 });
    expect(result.move?.san).toBe('Kxe2');
  });

  it('returns no move when the side to move is checkmated', () => {
    const result = search('R5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1', { depth: 3 });
    expect(result.move).toBeNull();
    expect(result.score).toBe(-MATE);
  });

  it('returns no move and a level score in stalemate', () => {
    const result = search('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', { depth: 3 });
    expect(result.move).toBeNull();
    expect(result.score).toBe(0);
  });

  it('never returns an illegal move over a whole game against itself', () => {
    const random = seeded(7);
    const chess = new Chess();
    const history = [chess.hash()];
    for (let ply = 0; ply < 80 && !chess.isGameOver(); ply += 1) {
      const fen = chess.fen();
      const result = search(fen, { depth: ply % 2 === 0 ? 2 : 1, history, variety: 20, random });
      expect(isLegal(fen, result.move?.san), `ply ${ply}: ${result.move?.san} in ${fen}`).toBe(true);
      chess.move(result.move?.san ?? '');
      history.push(chess.hash());
    }
  });

  it.each([
    BUSY,
    'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3',
    '8/P6k/8/8/8/8/6p1/K7 b - - 0 1',
    '4k3/8/8/8/4r3/8/4B3/4K3 w - - 0 1',
    'r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1',
  ])('returns a legal move in a sharp position: %s', (fen) => {
    for (let depth = 1; depth <= 3; depth += 1) {
      expect(isLegal(fen, search(fen, { depth }).move?.san)).toBe(true);
    }
  });

  it('stops at the node budget and still returns a legal move', () => {
    const result = search(BUSY, { depth: 4, nodeBudget: 2_000, timeBudgetMs: 60_000 });
    expect(isLegal(BUSY, result.move?.san)).toBe(true);
    expect(result.depth).toBeGreaterThanOrEqual(1);
    expect(result.depth).toBeLessThan(4);
  });

  it('does not hang: a full depth search of a busy position ends well inside a second', () => {
    const started = performance.now();
    const result = search(BUSY, { depth: 4 });
    const elapsed = performance.now() - started;
    expect(isLegal(BUSY, result.move?.san)).toBe(true);
    expect(elapsed).toBeLessThan(1_000);
  });

  it('stops at the time budget', () => {
    const started = performance.now();
    const result = search(BUSY, { depth: 4, nodeBudget: 50_000_000, timeBudgetMs: 30 });
    expect(performance.now() - started).toBeLessThan(600);
    expect(isLegal(BUSY, result.move?.san)).toBe(true);
  });

  it('clamps a depth outside the range', () => {
    expect(search(START, { depth: 99, nodeBudget: 3_000 }).depth).toBeLessThanOrEqual(MAX_DEPTH);
    expect(search(START, { depth: -5 }).depth).toBe(1);
    expect(isLegal(START, search(START, { depth: Number.NaN }).move?.san)).toBe(true);
  });

  it('plays the same move every time when variety is off', () => {
    const first = search(START, { depth: 2 });
    const second = search(START, { depth: 2 });
    expect(second.move).toEqual(first.move);
  });

  it('varies the opening when variety is on, and stays legal', () => {
    const seen = new Set<string>();
    for (const roll of [0, 0.2, 0.4, 0.6, 0.8, 0.999]) {
      const result = search(START, { depth: 2, variety: 40, random: () => roll });
      expect(isLegal(START, result.move?.san)).toBe(true);
      seen.add(result.move?.san ?? '');
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it('steers away from a position the game has already seen when it is winning', () => {
    const fen = '6k1/8/8/8/8/8/1Q6/K7 w - - 0 1';
    const best = search(fen, { depth: 2 });
    const after = new Chess(fen);
    after.move(best.move?.san ?? '');
    const again = search(fen, { depth: 2, history: [after.hash()] });
    expect(again.move?.san).not.toBe(best.move?.san);
    expect(again.score).toBeGreaterThan(500);
  });

  it('reports how far it looked', () => {
    const result = search(START, { depth: 3 });
    expect(result.depth).toBe(3);
    expect(result.nodes).toBeGreaterThan(20);
  });
});
