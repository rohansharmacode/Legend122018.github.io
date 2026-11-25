import { describe, expect, it } from 'vitest';
import { editDistance, findWord, knownWords, parseWords, suggest, unknownMessage } from './words';

describe('word table', () => {
  it('ignores case and extra spaces, and looks up two-word phrases whole', () => {
    expect(findWord('  Market   MAKER ')?.menu).toEqual({ type: 'open', appId: 'orderbook' });
    expect(findWord('About This Site')?.print).toBe('about');
    expect(findWord('nothing')).toBeUndefined();
  });

  it('gives no word to the Reader: it opens only with something to show', () => {
    for (const word of ['reader', 'lst', 'viewer']) {
      expect(findWord(word), word).toBeUndefined();
    }
  });

  it('keeps the egg out of the words a visitor is told about', () => {
    expect(knownWords()).not.toContain('sprt');
    expect(findWord('sprt')?.print).toBe('sprt');
  });
});

describe('parseWords', () => {
  it('reads open WORD and WORD go as an open', () => {
    expect(parseWords('open chess')).toMatchObject({ kind: 'entry', open: true });
    expect(parseWords('chess GO')).toMatchObject({ kind: 'entry', open: true });
    expect(parseWords('chess')).toMatchObject({ kind: 'entry', open: false });
    expect(parseWords('open')).toEqual({ kind: 'open', name: '' });
  });

  it('lets an app name win over a project code, and finds a bare code', () => {
    expect(parseWords('chess')).toMatchObject({ kind: 'entry' });
    expect(parseWords('mmsim')).toEqual({ kind: 'project', code: 'MMSIM' });
  });

  it('reads quote, read, cat and snap with their argument', () => {
    expect(parseWords('quote mmsim')).toEqual({ kind: 'quote', code: 'MMSIM' });
    expect(parseWords('read book/mmsim.inst')).toEqual({ kind: 'read', path: 'book/mmsim.inst' });
    expect(parseWords('cat contact.txt')).toEqual({ kind: 'read', path: 'contact.txt' });
    expect(parseWords('snap Left')).toEqual({ kind: 'snap', side: 'left' });
  });
});

describe('suggestions', () => {
  it('counts edits with adjacent swaps', () => {
    expect(editDistance('chss', 'chess')).toBe(1);
    expect(editDistance('cehss', 'chess')).toBe(1);
    expect(editDistance('abc', 'abc')).toBe(0);
    expect(editDistance('abc', 'xyz')).toBe(3);
  });

  it('suggests a known word within 2 edits, for words of 3 letters or more', () => {
    expect(suggest('chss')).toBe('chess');
    expect(suggest('contcat')).toBe('contact');
    expect(suggest('xyzzy')).toBeUndefined();
    expect(suggest('cs')).toBeUndefined();
  });

  it('words the reply as the spec does', () => {
    expect(unknownMessage({ typed: 'chss', suggestion: 'chess' })).toBe(
      'No command "chss". Did you mean "chess"? Type help for the list.',
    );
    expect(unknownMessage({ typed: 'xyz' })).toBe('No command "xyz". Type help for the list.');
  });
});
