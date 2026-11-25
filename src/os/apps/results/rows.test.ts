import { describe, expect, it } from 'vitest';
import { competitions, type Competition } from '../../../content/site';
import { tapeRow, tapeRows } from './rows';

function competition(overrides: Partial<Competition>): Competition {
  return {
    id: 'test',
    result: '3rd of 40',
    name: 'Some Event',
    date: 'Jan 2026',
    summary: 'Did a thing.',
    ...overrides,
  };
}

describe('tapeRow', () => {
  it('keeps a simple row as given, with the summary as its detail', () => {
    expect(tapeRow(competition({}))).toEqual({
      id: 'test',
      date: 'Jan 2026',
      event: 'Some Event',
      result: '3rd of 40',
      detail: ['Did a thing.'],
    });
  });

  it('shortens the event name at the first comma and keeps the full name in the detail', () => {
    const row = tapeRow(competition({ name: 'Some Event, at a place, in a town' }));
    expect(row.event).toBe('Some Event');
    expect(row.detail).toEqual(['Some Event, at a place, in a town.', 'Did a thing.']);
  });

  it('moves the part of the result after a semicolon into the detail', () => {
    const row = tapeRow(competition({ result: '3rd of 40; finalist (2nd of 9 in the heats)' }));
    expect(row.result).toBe('3rd of 40');
    expect(row.detail).toEqual(['Finalist (2nd of 9 in the heats).', 'Did a thing.']);
  });

  it('does not add a full stop after a question mark or an exclamation mark', () => {
    const row = tapeRow(
      competition({ name: 'Some Event, who won?', result: '3rd of 40; a close final!' }),
    );
    expect(row.detail).toEqual(['Some Event, who won?', 'A close final!', 'Did a thing.']);
  });
});

describe('tapeRows', () => {
  it('keeps the order of the content model, newest first', () => {
    expect(tapeRows().map((row) => row.id)).toEqual(competitions.map((item) => item.id));
  });

  it('shows rank and field as given, with no percentage that the content model lacks', () => {
    tapeRows().forEach((row, index) => {
      const source = competitions[index];
      expect(source?.result.startsWith(row.result)).toBe(true);
      expect(source?.name.startsWith(row.event)).toBe(true);
      expect(row.date).toBe(source?.date);
      expect(row.result).not.toContain('%');
    });
  });

  it('loses no part of a result or a name', () => {
    tapeRows().forEach((row, index) => {
      const source = competitions[index];
      const shown = [row.event, row.result, ...row.detail].join(' ').toLowerCase();
      for (const part of source?.result.split('; ') ?? []) {
        expect(shown).toContain(part.toLowerCase());
      }
      expect(shown).toContain((source?.summary ?? '').toLowerCase());
      for (const part of source?.name.split(', ') ?? []) {
        expect(shown).toContain(part.toLowerCase());
      }
    });
  });
});
