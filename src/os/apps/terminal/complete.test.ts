import { describe, expect, it } from 'vitest';
import { site } from '../../../content/site';
import { complete } from './complete';

function tab(input: string): string | null {
  return complete(input, site);
}

describe('complete', () => {
  it('gives null when there is no text to complete, so Tab can leave', () => {
    expect(tab('')).toBeNull();
    expect(tab('   ')).toBeNull();
    expect(tab('quote ')).toBeNull();
    expect(tab('read ')).toBeNull();
  });

  it('completes a word from the shared word list', () => {
    expect(tab('he')).toBe('help');
    expect(tab('ex')).toBe('experience');
    expect(tab('fla')).toBe('flat');
    expect(tab('flo')).toBe('float');
    expect(tab('led')).toBe('ledger');
    expect(tab('HE')).toBe('help');
  });

  it('adds a space after a word that takes an argument', () => {
    expect(tab('qu')).toBe('quote ');
    expect(tab('rea')).toBe('read ');
    expect(tab('sn')).toBe('snap ');
    expect(tab('op')).toBe('open ');
  });

  it('completes an app word in lower case and a project code in capitals', () => {
    expect(tab('ch')).toBe('chess');
    expect(tab('mms')).toBe('MMSIM');
    expect(tab('ge')).toBe('GECKO');
  });

  it('gives null when the word is already whole', () => {
    expect(tab('help')).toBeNull();
    expect(tab('chess')).toBeNull();
    expect(tab('quote MMSIM')).toBeNull();
    expect(tab('read contact.txt')).toBeNull();
  });

  it('gives null when nothing matches', () => {
    expect(tab('zz')).toBeNull();
    expect(tab('quote zz')).toBeNull();
    expect(tab('read zz')).toBeNull();
    expect(tab('help x')).toBeNull();
  });

  it('gives null when several words match and share nothing more', () => {
    expect(tab('c')).toBeNull();
    expect(tab('t')).toBeNull();
    expect(tab('mm')).toBeNull();
    expect(tab('quote m')).toBeNull();
  });

  it('extends to the shared start when several words match', () => {
    expect(tab('cl')).toBeNull();
    expect(tab('cu')).toBe('current');
    expect(tab('read bo')).toBe('read book/');
    expect(tab('read tape/2026-10')).toBe('read tape/2026-10-');
    expect(tab('read r')).toBe('read record/');
  });

  it('completes a code after quote', () => {
    expect(tab('quote mms')).toBe('quote MMSIM');
    expect(tab('quote f3')).toBe('quote F360');
  });

  it('completes a path after read or cat', () => {
    expect(tab('read con')).toBe('read contact.txt');
    expect(tab('cat ab')).toBe('cat about-this-site.txt');
    expect(tab('read book/mm')).toBe('read book/mmsim.inst');
    expect(tab('read seats/h')).toBe('read seats/hrt-visit.txt');
    expect(tab('read record/sk')).toBe('read record/skills.txt');
  });

  it('completes a word after open, and a side after snap', () => {
    expect(tab('open exp')).toBe('open experience');
    expect(tab('snap l')).toBe('snap left');
    expect(tab('snap f')).toBe('snap full');
    expect(tab('snap r')).toBeNull();
    expect(tab('snap re')).toBe('snap restore');
  });

  it('does not complete past the second word', () => {
    expect(tab('quote MMSIM g')).toBeNull();
    expect(tab('snap left r')).toBeNull();
  });

  it('never offers the egg', () => {
    expect(tab('sp')).toBeNull();
    expect(tab('spr')).toBeNull();
  });

  it('always ends in a state where a second Tab leaves', () => {
    for (const start of ['he', 'qu', 'ch', 'cu', 'read bo', 'quote mms', 'snap l', 'read con']) {
      let text = start;
      // No chain of completions is longer than a few steps.
      for (let step = 0; step < 5; step += 1) {
        const next = tab(text);
        if (next === null) {
          break;
        }
        expect(next.length).toBeGreaterThan(text.length);
        text = next;
      }
      expect(tab(text), start).toBeNull();
    }
  });
});
