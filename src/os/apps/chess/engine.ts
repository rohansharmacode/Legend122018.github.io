/*
 * The demo engine. It is a small browser demo written for this site.
 * It is not the owner's competition engine and shares no code with it.
 *
 * What it does:
 *   - negamax search with alpha-beta cut-offs, deepened one ply at a time
 *   - a short capture-only search at the leaves, so it does not stop in mid exchange
 *   - move ordering: last best move, then captures (biggest victim, smallest attacker),
 *     then promotions, then two "killer" moves per ply
 *   - an evaluation made of material and piece-square tables
 *   - a return to an earlier position of the game counts as a draw
 *   - a node budget and a time budget, so a move always comes back quickly
 *
 * chess.js makes and checks the moves. This file only chooses between them.
 */
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import { fastBoard, squareName, type FastBoard, type RawMove } from './fastboard';

/** Score of a checkmate at the root, in centipawns. Mates further away score a little less. */
export const MATE = 100_000;
/** Any score beyond this is a forced mate. */
export const MATE_BOUND = MATE - 1_000;

export const MIN_DEPTH = 1;
export const MAX_DEPTH = 4;

const INFINITE = 1_000_000;
const MAX_PLY = 16;
const QUIET_SEARCH_PLIES = 6;
const DEFAULT_NODE_BUDGET = 120_000;
const DEFAULT_TIME_BUDGET_MS = 400;
/** The side choosing the move counts a drawn game as slightly worse than level, so it does not repeat moves for no reason. */
const DRAW_PENALTY = 20;

const VALUE: Record<PieceSymbol, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
/** Weight of each piece when judging how far the game is from an endgame. */
const PHASE: Record<PieceSymbol, number> = { p: 0, n: 1, b: 1, r: 2, q: 4, k: 0 };
const FULL_PHASE = 24;
const PROMOTIONS = 'nbrq';

/*
 * Piece-square tables, built from short rules and written for this site.
 * Each rule takes a file (0 is a) and a rank counted from the piece's own side (0 is home).
 */
type SquareRule = (file: number, rank: number) => number;

/** 0 on the rim, 3 on the two middle files or ranks. */
const fromEdge = (n: number): number => Math.min(n, 7 - n);
/** 0 on the outer ring of the board, 3 on the four centre squares. */
const ring = (file: number, rank: number): number => Math.min(fromEdge(file), fromEdge(rank));
const pick = (values: readonly number[], index: number): number => values[index] ?? 0;

function table(rule: SquareRule): Int16Array {
  const out = new Int16Array(128);
  for (let rank = 0; rank < 8; rank += 1) {
    for (let file = 0; file < 8; file += 1) {
      out[((7 - rank) << 4) | file] = rule(file, rank);
    }
  }
  return out;
}

const PAWN_ADVANCE = [0, 0, 4, 8, 14, 28, 50, 0];

const TABLES: Record<PieceSymbol, Int16Array> = {
  // Pawns: push on, take the centre, do not leave the centre pawns at home.
  p: table((file, rank) => {
    const central = fromEdge(file) === 3;
    const centre = central && (rank === 3 || rank === 4) ? 20 : 0;
    const asleep = central && rank === 1 ? -20 : 0;
    return pick(PAWN_ADVANCE, rank) + centre + asleep;
  }),
  // Knights and bishops: better towards the middle.
  n: table((file, rank) => pick([-45, -15, 8, 18], ring(file, rank))),
  b: table((file, rank) => pick([-14, 4, 10, 12], ring(file, rank))),
  // Rooks: the seventh rank, or a centre file at home.
  r: table((file, rank) => (rank === 6 ? 18 : 0) + (rank === 0 && fromEdge(file) === 3 ? 8 : 0)),
  q: table((file, rank) => pick([-8, 0, 4, 6], ring(file, rank))),
  // King while pieces are on: stay home, near a corner.
  k: table((file, rank) => (rank === 0 ? pick([18, 30, 8, -12], fromEdge(file)) : rank === 1 ? -25 : -50)),
};

/** King once the pieces are gone: walk to the middle. */
const KING_ENDGAME = table((file, rank) => pick([-35, -12, 12, 26], ring(file, rank)));

function evaluateBoard(board: FastBoard): number {
  const squares = board._board;
  let score = 0;
  let phase = 0;
  let whiteKing = -1;
  let blackKing = -1;
  for (let index = 0; index < 120; index += 1) {
    if (index & 0x88) {
      index += 7;
      continue;
    }
    const piece = squares[index];
    if (!piece) continue;
    const white = piece.color === 'w';
    // Black reads the same tables upside down.
    const seat = white ? index : index ^ 0x70;
    if (piece.type === 'k') {
      if (white) whiteKing = seat;
      else blackKing = seat;
      continue;
    }
    phase += PHASE[piece.type];
    const worth = VALUE[piece.type] + (TABLES[piece.type][seat] ?? 0);
    score += white ? worth : -worth;
  }
  const early = Math.min(phase, FULL_PHASE);
  const late = FULL_PHASE - early;
  const king = (seat: number): number =>
    seat < 0 ? 0 : ((TABLES.k[seat] ?? 0) * early + (KING_ENDGAME[seat] ?? 0) * late) / FULL_PHASE;
  return Math.round(score + king(whiteKing) - king(blackKing));
}

/** Static evaluation in centipawns. Positive is good for White. */
export function evaluate(chess: Chess): number {
  return evaluateBoard(fastBoard(chess));
}

export interface SearchOptions {
  /** Plies to look ahead, 1 to 4. Values outside the range are clamped. */
  depth: number;
  /** Positions the search may visit before it stops deepening. */
  nodeBudget?: number;
  /** Milliseconds the search may run before it stops deepening. */
  timeBudgetMs?: number;
  /** chess.js hashes of the positions already seen in this game. The search scores a return to one as a draw. */
  history?: readonly string[];
  /** Pick at random between root moves within this many centipawns of the best. 0 always plays the best. */
  variety?: number;
  /** Source of randomness for variety. Returns a number from 0 up to, not including, 1. */
  random?: () => number;
}

export interface EngineMove {
  from: Square;
  to: Square;
  promotion?: PieceSymbol;
  san: string;
}

export interface SearchResult {
  /** The chosen move, or null when the side to move has none. */
  move: EngineMove | null;
  /** Centipawns, from the point of view of the side to move. */
  score: number;
  /** Deepest ply count that was searched in full. */
  depth: number;
  /** Positions visited. */
  nodes: number;
}

interface RootChoice {
  move: RawMove;
  score: number;
}

function moveKey(move: RawMove): number {
  const promotion = move.promotion ? PROMOTIONS.indexOf(move.promotion) + 1 : 0;
  return (move.from << 11) | (move.to << 4) | promotion;
}

function clampDepth(depth: number): number {
  const whole = Number.isFinite(depth) ? Math.floor(depth) : MIN_DEPTH;
  return Math.min(MAX_DEPTH, Math.max(MIN_DEPTH, whole));
}

/** Choose a move for the side to move in the given position. Always returns, and never an illegal move. */
export function search(fen: string, options: SearchOptions): SearchResult {
  const chess = new Chess(fen);
  const board = fastBoard(chess);
  const maxDepth = clampDepth(options.depth);
  const nodeBudget = options.nodeBudget ?? DEFAULT_NODE_BUDGET;
  const deadline = performance.now() + (options.timeBudgetMs ?? DEFAULT_TIME_BUDGET_MS);
  const variety = Math.max(0, options.variety ?? 0);
  const random = options.random ?? Math.random;
  const seen = new Set(options.history ?? []);
  const path: string[] = [];
  const killers = new Int32Array(MAX_PLY * 2).fill(-1);

  let nodes = 0;
  let limited = false;
  let stopped = false;

  /** Count a node and stop the search when a budget runs out. Depth 1 always finishes. */
  const visit = (): void => {
    nodes += 1;
    if (!limited) return;
    if (nodes >= nodeBudget || ((nodes & 255) === 0 && performance.now() > deadline)) {
      stopped = true;
    }
  };

  const evaluateForMover = (): number => {
    const score = evaluateBoard(board);
    return chess.turn() === 'w' ? score : -score;
  };

  const sort = (moves: RawMove[], ply: number, first: number): RawMove[] => {
    const killerA = killers[ply * 2];
    const killerB = killers[ply * 2 + 1];
    for (const move of moves) {
      const key = moveKey(move);
      if (key === first) move.order = 100_000;
      else if (move.captured) move.order = 10_000 + VALUE[move.captured] * 10 - VALUE[move.piece];
      else if (move.promotion) move.order = 9_000 + VALUE[move.promotion];
      else if (key === killerA || key === killerB) move.order = 8_000;
      else move.order = 0;
    }
    return moves.sort((a, b) => (b.order ?? 0) - (a.order ?? 0));
  };

  /**
   * Captures only, until the position is quiet. Quiet promotions are left to the main
   * search: seeing them here would let the engine put a promotion off for ever.
   */
  const quiet = (alpha: number, beta: number, pliesLeft: number): number => {
    visit();
    if (stopped) return 0;
    const standing = evaluateForMover();
    if (pliesLeft <= 0 || standing >= beta) return standing;
    let best = standing;
    let floor = Math.max(alpha, standing);
    const mover = chess.turn();
    const loud = board._moves({ legal: false }).filter((move) => move.captured);
    for (const move of sort(loud, MAX_PLY - 1, -1)) {
      board._makeMove(move);
      if (board._isKingAttacked(mover)) {
        board._undoMove();
        continue;
      }
      const score = -quiet(-beta, -floor, pliesLeft - 1);
      board._undoMove();
      if (stopped) return 0;
      if (score > best) {
        best = score;
        if (score > floor) floor = score;
        if (floor >= beta) break;
      }
    }
    return best;
  };

  const negamax = (depth: number, alpha: number, beta: number, ply: number): number => {
    const hash = chess.hash();
    if (chess.isDrawByFiftyMoves() || seen.has(hash) || path.includes(hash)) {
      visit();
      // At an odd ply the opponent of the side choosing the move is to play.
      return ply % 2 === 1 ? DRAW_PENALTY : -DRAW_PENALTY;
    }
    const inCheck = chess.isCheck();
    let left = depth;
    if (left <= 0) {
      // Never stand still while in check: look one ply further instead.
      if (!inCheck || ply >= MAX_PLY) return quiet(alpha, beta, QUIET_SEARCH_PLIES);
      left = 1;
    }
    visit();
    if (stopped) return 0;

    const mover = chess.turn();
    let floor = alpha;
    let best = -INFINITE;
    let legalMoves = 0;
    path.push(hash);
    for (const move of sort(board._moves({ legal: false }), ply, -1)) {
      board._makeMove(move);
      if (board._isKingAttacked(mover)) {
        board._undoMove();
        continue;
      }
      legalMoves += 1;
      const score = -negamax(left - 1, -beta, -floor, ply + 1);
      board._undoMove();
      if (stopped) {
        path.pop();
        return 0;
      }
      if (score > best) {
        best = score;
        if (score > floor) floor = score;
        if (floor >= beta) {
          if (!move.captured && ply < MAX_PLY) {
            killers[ply * 2 + 1] = killers[ply * 2] ?? -1;
            killers[ply * 2] = moveKey(move);
          }
          break;
        }
      }
    }
    path.pop();
    if (legalMoves === 0) return inCheck ? -(MATE - ply) : 0;
    return best;
  };

  /**
   * Search every root move. Returns the moves within `margin` of the best, best first,
   * or null when a budget ran out before the end.
   */
  const searchRoot = (depth: number, first: number, margin: number): RootChoice[] | null => {
    const mover = chess.turn();
    const choices: RootChoice[] = [];
    let best = -INFINITE;
    path.push(chess.hash());
    for (const move of sort(board._moves({ legal: false }), 0, first)) {
      board._makeMove(move);
      if (board._isKingAttacked(mover)) {
        board._undoMove();
        continue;
      }
      const floor = Math.max(-INFINITE, best - margin);
      const score = -negamax(depth - 1, -INFINITE, -floor, 1);
      board._undoMove();
      if (stopped) {
        path.pop();
        return null;
      }
      if (score > floor) choices.push({ move, score });
      if (score > best) best = score;
    }
    path.pop();
    return choices
      .filter((choice) => choice.score === best || choice.score > best - margin)
      .sort((a, b) => b.score - a.score);
  };

  let chosen: RootChoice | null = null;
  let reached = 0;
  let first = -1;
  for (let depth = 1; depth <= maxDepth; depth += 1) {
    limited = depth > 1;
    const choices = searchRoot(depth, first, variety);
    const top = choices?.[0];
    if (!choices || !top) break;
    const index = variety > 0 ? Math.min(choices.length - 1, Math.floor(random() * choices.length)) : 0;
    chosen = choices[index] ?? top;
    reached = depth;
    first = moveKey(top.move);
    // A forced mate for the mover will not get shorter by looking deeper.
    if (top.score > MATE_BOUND) {
      chosen = top;
      break;
    }
  }

  if (!chosen) {
    return { move: null, score: chess.isCheck() ? -MATE : 0, depth: 0, nodes };
  }
  return { move: confirm(fen, chosen.move), score: chosen.score, depth: reached, nodes };
}

/** Pass the chosen move through the public chess.js interface. It gives the notation and a last legality check. */
function confirm(fen: string, raw: RawMove): EngineMove | null {
  const chess = new Chess(fen);
  const wanted = { from: squareName(raw.from), to: squareName(raw.to), promotion: raw.promotion };
  let move;
  try {
    move = chess.move(raw.promotion ? wanted : { from: wanted.from, to: wanted.to });
  } catch {
    // Should not happen. If it does, play any legal move in place of an illegal one.
    move = chess.moves({ verbose: true })[0];
  }
  if (!move) return null;
  const result: EngineMove = { from: move.from, to: move.to, san: move.san };
  if (move.promotion) result.promotion = move.promotion;
  return result;
}
