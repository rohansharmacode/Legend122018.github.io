import { describe, expect, it } from 'vitest';
import { SPRT_BOUND, runSprt, sprtText } from './sprt';
import { seededRandom } from './sprt.testutil';

/** A generator that gives the listed numbers, then repeats the last one. */
function fixed(...values: number[]): () => number {
  let index = 0;
  return () => {
    const value = values[Math.min(index, values.length - 1)] ?? 0;
    index += 1;
    return value;
  };
}

describe('seededRandom', () => {
  it('repeats for the same seed and stays in range', () => {
    const a = seededRandom(42);
    const b = seededRandom(42);
    for (let index = 0; index < 200; index += 1) {
      const value = a();
      expect(value).toBe(b());
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
    expect(seededRandom(1)()).not.toBe(seededRandom(2)());
  });
});

describe('runSprt', () => {
  it('uses bounds of about 2.94 each way', () => {
    expect(SPRT_BOUND.toFixed(2)).toBe('2.94');
  });

  it('accepts H0 after 14 tails in a row', () => {
    // First draw 0.9 picks the fair coin. Every later draw is tails.
    expect(runSprt(fixed(0.9, 0.99))).toEqual({ rows: [], verdict: 'H0', flips: 14 });
  });

  it('accepts H1 after 17 heads in a row', () => {
    // First draw 0.1 picks the biased coin. Every later draw is heads.
    expect(runSprt(fixed(0.1, 0))).toEqual({ rows: [], verdict: 'H1', flips: 17 });
  });

  it('gives the same run for the same seed', () => {
    expect(runSprt(seededRandom(7))).toEqual(runSprt(seededRandom(7)));
  });

  it('stays inside its limits for many seeds and reaches both verdicts', () => {
    const verdicts = new Set<string>();
    let longest = 0;
    for (let seed = 1; seed <= 300; seed += 1) {
      const run = runSprt(seededRandom(seed));
      verdicts.add(run.verdict);
      longest = Math.max(longest, run.rows.length);
      expect(run.flips).toBeGreaterThanOrEqual(14);
      expect(run.flips).toBeLessThanOrEqual(2000);
      expect(run.rows.length).toBeLessThanOrEqual(10);
      let last = 0;
      for (const row of run.rows) {
        expect(row.flips).toBeGreaterThan(last);
        expect(row.flips).toBeLessThan(run.flips);
        // The test was still running at every checkpoint.
        expect(Math.abs(row.llr)).toBeLessThan(SPRT_BOUND);
        last = row.flips;
      }
    }
    expect(verdicts).toEqual(new Set(['H0', 'H1']));
    expect(longest).toBeGreaterThan(0);
  });
});

describe('sprtText', () => {
  const run = {
    rows: [
      { flips: 120, llr: 0.84 },
      { flips: 240, llr: -1.5 },
    ],
    verdict: 'H1' as const,
    flips: 263,
  };

  it('prints the header, each row and the verdict when motion is allowed', () => {
    expect(sprtText(run, false)).toEqual({
      header: 'Sequential test on a simulated coin. Demo only, not match data.',
      rows: [
        'flips 120   LLR +0.84   bounds -2.94, +2.94',
        'flips 240   LLR -1.50   bounds -2.94, +2.94',
      ],
      verdict: [
        'Accept H1 after 263 flips (simulated).',
        'The chess engine gates each change on a test like this.',
      ],
    });
  });

  it('prints no rows with reduced motion', () => {
    const text = sprtText(run, true);
    expect(text.rows).toEqual([]);
    expect(text.header).toBe(sprtText(run, false).header);
    expect(text.verdict).toEqual(sprtText(run, false).verdict);
  });

  it('names H0 when the test accepts it', () => {
    expect(sprtText({ rows: [], verdict: 'H0', flips: 14 }, false).verdict[0]).toBe(
      'Accept H0 after 14 flips (simulated).',
    );
  });

  it('says the run is simulated, in the header and in the verdict', () => {
    const text = sprtText(run, false);
    expect(text.header).toContain('simulated');
    expect(text.header).toContain('not match data');
    expect(text.verdict[0]).toContain('(simulated)');
  });
});
