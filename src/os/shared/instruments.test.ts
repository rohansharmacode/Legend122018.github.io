import { describe, expect, it } from 'vitest';
import { projects } from '../../content/site';
import { findInstrument, watchlist } from './instruments';

/** The words of a project that a label may repeat, in lower case. "1,310" becomes "1310". */
function sourceText(project: (typeof projects)[number]): string {
  return [project.name, project.summary, project.result, ...project.builtWith]
    .join(' ')
    .toLowerCase()
    .replace(/(\d),(?=\d{3})/g, '$1');
}

function escaped(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** True when `token` stands alone in `source`: not inside a longer word or a longer number. */
function hasToken(source: string, token: string): boolean {
  const before = '(?<![a-z0-9])(?<!\\d[.,])';
  const after = '(?![a-z0-9*])(?![.,]\\d)';
  return new RegExp(`${before}${escaped(token)}${after}`).test(source);
}

/**
 * True when the source text backs the label.
 * A rank such as "4/~200" needs "4th of about 200" (no "about" without the "~").
 * Any other label needs each of its words as a whole word or a whole number.
 */
function labelIsBacked(label: string, source: string): boolean {
  const lower = label.toLowerCase();
  const rank = /^(\d+)\/(~?)(\d+)$/.exec(lower);
  if (rank) {
    const [, place = '', rough = '', field = ''] = rank;
    const of = rough ? ' of about ' : ' of ';
    return new RegExp(`(?<![\\d.,])${place}(?:st|nd|rd|th)${of}${field}(?!\\d)(?![.,]\\d)`).test(source);
  }
  return lower.split(/\s+/).every((word) => word.length > 0 && hasToken(source, word));
}

describe('watchlist', () => {
  it('has one row for every project, with unique symbols', () => {
    expect(watchlist).toHaveLength(projects.length);
    expect(new Set(watchlist.map((item) => item.sym)).size).toBe(watchlist.length);
    expect(new Set(watchlist.map((item) => item.project.id)).size).toBe(watchlist.length);
    for (const item of watchlist) {
      expect(item.sym).toMatch(/^[A-Z0-9]{2,6}$/);
    }
  });

  it('only shows figures that are in the content model', () => {
    for (const item of watchlist) {
      expect(labelIsBacked(item.last, sourceText(item.project)), `${item.sym}: "${item.last}"`).toBe(
        true,
      );
    }
  });

  it('checks labels as whole words and whole numbers, so a drifted label fails', () => {
    const chess = 'chess engine 4th of 500 teams in the ai chessathon.';
    expect(labelIsBacked('4/500', chess)).toBe(true);
    expect(labelIsBacked('4/50', chess)).toBe(false);
    expect(labelIsBacked('5/500', chess)).toBe(false);
    expect(labelIsBacked('4/~500', chess)).toBe(false);
    expect(labelIsBacked('4/~200', '4th of about 200 at accel.')).toBe(true);
    expect(labelIsBacked('4/200', '4th of about 200 at accel.')).toBe(false);
    expect(labelIsBacked('10/1310', '10th of 1310 teams; uk finalist.')).toBe(true);
    expect(labelIsBacked('1/1310', '10th of 1310 teams; uk finalist.')).toBe(false);

    const sim = 'out-of-sample sharpe 2.2 over 1000 unseen days. max drawdown 4.4% vs 37.8%.';
    expect(labelIsBacked('SHARPE 2.2', sim)).toBe(true);
    expect(labelIsBacked('SHARPE 2', sim)).toBe(false);
    expect(labelIsBacked('SHARPE 4', sim)).toBe(false);
    expect(labelIsBacked('SHARPE 7.8', sim)).toBe(false);
    expect(labelIsBacked('SHARP 2.2', sim)).toBe(false);
    expect(labelIsBacked('100 DAYS', sim)).toBe(false);
    expect(labelIsBacked('EPQ A*', 'epq graded a*.')).toBe(true);
    expect(labelIsBacked('EPQ A', 'epq graded a*.')).toBe(false);
    expect(labelIsBacked('LIVE', 'live.')).toBe(true);
    expect(labelIsBacked('LIVE', 'delivered.')).toBe(false);
  });

  it('finds an instrument whatever the case', () => {
    expect(findInstrument('mmsim')?.project.id).toBe('market-making-simulator');
    expect(findInstrument(' Orbit ')?.sym).toBe('ORBIT');
    expect(findInstrument('nothing')).toBeUndefined();
  });
});
