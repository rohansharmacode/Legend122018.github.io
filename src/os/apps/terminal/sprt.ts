/*
 * The "sprt" easter egg: a sequential probability ratio test on a simulated coin.
 * It is a demo. It uses no match data and shows no result of the owner's.
 *
 * H0: the coin is fair (heads 0.5). H1: the coin is biased (heads 0.6).
 * Each flip adds to the log likelihood ratio (LLR). The test stops when the LLR
 * crosses a bound. With 5% error rates both ways the bounds are -ln 19 and +ln 19.
 */

export interface SprtRow {
  flips: number;
  llr: number;
}

export interface SprtRun {
  /** Checkpoints before the end, nine at most. */
  rows: SprtRow[];
  verdict: 'H0' | 'H1';
  /** Flips taken to reach the verdict. */
  flips: number;
}

export const SPRT_BOUND = Math.log(19);

const P0 = 0.5;
const P1 = 0.6;
const HEADS = Math.log(P1 / P0);
const TAILS = Math.log((1 - P1) / (1 - P0));
/** A truncated test: at the cap the nearer hypothesis is accepted. In practice it is not reached. */
const MAX_FLIPS = 2000;

/** Run one test. The first draw picks whether the simulated coin is fair or biased. */
export function runSprt(random: () => number): SprtRun {
  const heads = random() < 0.5 ? P1 : P0;
  const path: number[] = [];
  let llr = 0;
  while (path.length < MAX_FLIPS && Math.abs(llr) < SPRT_BOUND) {
    llr += random() < heads ? HEADS : TAILS;
    path.push(llr);
  }
  const flips = path.length;
  // Checkpoints every 20 flips, or a wider step for a long run, so there are never more than nine.
  const step = 20 * Math.ceil(flips / 200);
  const rows: SprtRow[] = [];
  for (let at = step; at < flips; at += step) {
    rows.push({ flips: at, llr: path[at - 1] ?? 0 });
  }
  return { rows, verdict: llr > 0 ? 'H1' : 'H0', flips };
}

function signed(value: number): string {
  return `${value < 0 ? '-' : '+'}${Math.abs(value).toFixed(2)}`;
}

export interface SprtText {
  header: string;
  /** One line per checkpoint. Empty when motion is reduced. */
  rows: string[];
  /** The verdict, then the closing line. */
  verdict: string[];
}

/** With motion the rows print one by one. With reduced motion only the header and verdict show. */
export function sprtText(run: SprtRun, reducedMotion: boolean): SprtText {
  const bounds = `bounds ${signed(-SPRT_BOUND)}, ${signed(SPRT_BOUND)}`;
  return {
    header: 'Sequential test on a simulated coin. Demo only, not match data.',
    rows: reducedMotion
      ? []
      : run.rows.map(
          (row) => `flips ${String(row.flips).padEnd(5)} LLR ${signed(row.llr)}   ${bounds}`,
        ),
    verdict: [
      `Accept ${run.verdict} after ${run.flips} flips (simulated).`,
      'The chess engine gates each change on a test like this.',
    ],
  };
}
