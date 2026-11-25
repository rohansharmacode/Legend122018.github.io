import { describe, expect, it } from 'vitest';
import { projects, type Project } from '../../../content/site';
import {
  ADVICE_NOTE,
  NO_INSTRUMENT,
  figureRows,
  linkLabel,
  resolveTarget,
  splitLinks,
  splitStatus,
} from './resolve';

function project(overrides: Partial<Project>): Project {
  return {
    id: 'test',
    name: 'Test',
    summary: 'A test.',
    builtWith: [],
    result: 'Done.',
    featured: false,
    ...overrides,
  };
}

describe('resolveTarget', () => {
  it('shows nothing chosen when there are no arguments', () => {
    expect(resolveTarget(undefined).kind).toBe('empty');
    expect(resolveTarget({}).kind).toBe('empty');
    expect(resolveTarget({ sym: '  ' }).kind).toBe('empty');
  });

  it('finds an instrument by symbol, by project id or by path', () => {
    for (const args of [
      { sym: 'mmsim' },
      { id: 'market-making-simulator' },
      { path: 'book/mmsim.inst' },
      { file: 'desk:/book/MMSIM.inst' },
    ]) {
      const target = resolveTarget(args);
      expect(target.kind).toBe('instrument');
      if (target.kind === 'instrument') {
        expect(target.instrument.symbol).toBe('MMSIM');
      }
    }
  });

  it('opens a text file by path', () => {
    const target = resolveTarget({ path: 'contact.txt' });
    expect(target.kind).toBe('text');
    if (target.kind === 'text') {
      expect(target.file.name).toBe('contact.txt');
    }
  });

  it('lets a path win over a symbol', () => {
    expect(resolveTarget({ path: 'contact.txt', sym: 'MMSIM' }).kind).toBe('text');
  });

  it('skips a blank argument and uses the next one', () => {
    const byFile = resolveTarget({ path: '', file: 'book/mmsim.inst' });
    expect(byFile.kind).toBe('instrument');
    const byId = resolveTarget({ sym: '  ', id: 'chess-engine' });
    expect(byId.kind).toBe('instrument');
    if (byId.kind === 'instrument') {
      expect(byId.instrument.symbol).toBe('CHESS');
    }
    expect(resolveTarget({ path: ' ', file: '', sym: 'MMSIM' }).kind).toBe('instrument');
  });

  it('reports an unknown symbol, a missing file and a folder', () => {
    expect(resolveTarget({ sym: 'XYZ' })).toEqual({ kind: 'missing', message: NO_INSTRUMENT });
    expect(resolveTarget({ path: 'book/xyz.inst' })).toEqual({
      kind: 'missing',
      message: 'No file at "book/xyz.inst".',
    });
    expect(resolveTarget({ path: 'book/' })).toEqual({
      kind: 'missing',
      message: '"book/" is a folder.',
    });
  });

  it('shortens long input before showing it back', () => {
    const target = resolveTarget({ path: `nowhere/${'a'.repeat(500)}\n<b>` });
    expect(target.kind).toBe('missing');
    if (target.kind === 'missing') {
      expect(target.message.length).toBeLessThan(120);
      expect(target.message).not.toContain('\n');
    }
  });
});

describe('splitLinks', () => {
  it('cuts a line into text and web addresses', () => {
    expect(splitLinks('GitHub    https://github.com/x')).toEqual([
      { text: 'GitHub    ' },
      { text: 'https://github.com/x', href: 'https://github.com/x' },
    ]);
    expect(splitLinks('see https://a.example and https://b.example.')).toEqual([
      { text: 'see ' },
      { text: 'https://a.example', href: 'https://a.example' },
      { text: ' and ' },
      { text: 'https://b.example.', href: 'https://b.example.' },
    ]);
  });

  it('leaves a line with no address, the email address included, as plain text', () => {
    expect(splitLinks('Email     someone@example.com')).toEqual([{ text: 'Email     someone@example.com' }]);
    expect(splitLinks('')).toEqual([{ text: '' }]);
  });
});

describe('splitStatus', () => {
  it('moves the closing advice note out of the status', () => {
    expect(splitStatus(`Worth more than it costs. ${ADVICE_NOTE}`)).toEqual({
      status: 'Worth more than it costs.',
      note: ADVICE_NOTE,
    });
  });

  it('leaves any other status alone', () => {
    expect(splitStatus('Live.')).toEqual({ status: 'Live.' });
  });

  it('finds the note on exactly the projects whose text carries it', () => {
    const withNote = projects.filter((item) => splitStatus(item.result).note);
    expect(withNote.map((item) => item.id)).toEqual(
      projects.filter((item) => item.result.includes(ADVICE_NOTE)).map((item) => item.id),
    );
    expect(withNote.length).toBeGreaterThan(0);
  });
});

describe('figureRows', () => {
  it('gives each clause with a number its own row', () => {
    const rows = figureRows(
      project({
        result: 'Ratio 2.2 over 1,000 days. Loss 4.4% vs 37.8%; pulls 338 sources and found 110 weeks, all checked.',
        builtWith: ['Python', '23 tests'],
      }),
    );
    expect(rows).toEqual([
      'Ratio 2.2 over 1,000 days',
      'Loss 4.4% vs 37.8%',
      'Pulls 338 sources',
      'Found 110 weeks',
      '23 tests',
    ]);
  });

  it('gives no rows when the status has no number', () => {
    expect(figureRows(project({ result: 'In progress.' }))).toEqual([]);
  });

  it('only ever cuts the text of the content model, never rewrites it', () => {
    for (const item of projects) {
      const source = `${item.result} ${item.builtWith.join(' ')}`.toLowerCase();
      for (const row of figureRows(item)) {
        expect(source).toContain(row.toLowerCase());
        expect(row).toMatch(/\d/);
      }
    }
  });

  it('keeps every number of every status', () => {
    for (const item of projects) {
      const status = splitStatus(item.result).status;
      const wanted = status.match(/\d[\d,.]*\d|\d/g) ?? [];
      const rows = figureRows(item).join(' | ');
      for (const number of wanted) {
        expect(rows).toContain(number);
      }
    }
  });
});

describe('linkLabel', () => {
  it('names a repository link and any other link', () => {
    expect(linkLabel('https://github.com/someone/thing')).toBe('GitHub');
    expect(linkLabel('https://someone.github.io/thing/')).toBe('Website');
    expect(linkLabel('not a url')).toBe('Website');
  });
});
