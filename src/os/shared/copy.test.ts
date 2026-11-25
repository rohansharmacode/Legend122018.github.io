import { describe, expect, it } from 'vitest';
import { competitions, education, experience, headlineResults } from '../../content/site';
import {
  beforeComma,
  compactPlace,
  courseLine,
  currentLines,
  currentShort,
  lowerFirst,
  profileLinks,
  shortUrl,
  withStop,
} from './copy';

describe('compactPlace', () => {
  it('writes rank and field in board notation', () => {
    expect(compactPlace('1st')).toBe('1ST');
    expect(compactPlace('4th of 500')).toBe('4/500');
    expect(compactPlace('10th of 1,310')).toBe('10/1310');
    expect(compactPlace('4th of about 200')).toBe('4/~200');
    expect(compactPlace('2nd of 120')).toBe('2/120');
  });

  it('returns other text in capitals, unchanged', () => {
    expect(compactPlace('In progress')).toBe('IN PROGRESS');
    expect(compactPlace('4th of 500 teams')).toBe('4TH OF 500 TEAMS');
  });

  it('never makes a percentage from a headline result', () => {
    for (const result of headlineResults) {
      const figure = compactPlace(result.place);
      expect(figure).not.toContain('%');
      // Only the characters the display face holds.
      expect(figure).toMatch(/^[A-Z0-9/~ ]+$/);
    }
  });
});

describe('lowerFirst', () => {
  it('lowers an ordinary capitalised first word', () => {
    expect(lowerFirst('Building a bot.')).toBe('building a bot.');
    expect(lowerFirst('In progress')).toBe('in progress');
    expect(lowerFirst('A bot')).toBe('a bot');
    expect(lowerFirst('Finalist, then winner')).toBe('finalist, then winner');
  });

  it('leaves an acronym or a mixed-case name as given', () => {
    expect(lowerFirst('UK finalist')).toBe('UK finalist');
    expect(lowerFirst('OpenAI day')).toBe('OpenAI day');
    expect(lowerFirst('C++ bot')).toBe('C++ bot');
    expect(lowerFirst('4th of 500')).toBe('4th of 500');
    expect(lowerFirst('')).toBe('');
  });
});

describe('withStop', () => {
  it('adds a full stop only when the sentence is still open', () => {
    expect(withStop('In progress')).toBe('In progress.');
    expect(withStop('In progress.')).toBe('In progress.');
    expect(withStop('Is it done?')).toBe('Is it done?');
    expect(withStop('Done!')).toBe('Done!');
  });
});

describe('courseLine', () => {
  it('puts the school between the subject and the year', () => {
    const entry = { id: 'x', school: 'A College', course: 'Subject, Year 9', details: [], dates: '' };
    expect(courseLine(entry)).toBe('Subject, A College. Year 9.');
  });

  it('falls back to course then school for any other shape', () => {
    const entry = { id: 'x', school: 'A School', course: 'Many, small, parts', details: [], dates: '' };
    expect(courseLine(entry)).toBe('Many, small, parts, A School.');
    expect(courseLine(undefined)).toBe(courseLine(education[0]));
  });

  it('uses the first education entry from the content model', () => {
    const first = education[0];
    expect(first).toBeDefined();
    expect(courseLine()).toContain(first?.school ?? '');
  });
});

describe('current work', () => {
  it('lists each open competition, then the lead role', () => {
    const open = competitions.filter((competition) => competition.inProgress);
    const lines = currentLines();
    expect(lines).toHaveLength(open.length + 1);
    open.forEach((competition, index) => {
      expect(lines[index]).toContain(competition.name);
      expect(lines[index]).toContain(competition.date);
    });
    expect(lines.at(-1)).toContain(experience[0]?.role ?? '');
    expect(lines.at(-1)).toContain(beforeComma(experience[0]?.organisation ?? ''));
  });

  it('ends every line with exactly one full stop', () => {
    for (const line of [...currentLines(), currentShort()]) {
      expect(line.endsWith('.')).toBe(true);
      expect(line.endsWith('..')).toBe(false);
    }
  });
});

describe('links', () => {
  it('shortens a web address for display', () => {
    expect(shortUrl('https://www.example.org/in/someone/')).toBe('example.org/in/someone');
    expect(shortUrl('http://example.org')).toBe('example.org');
  });

  it('offers GitHub and LinkedIn only as profile links', () => {
    expect(profileLinks().map((link) => link.id)).toEqual(['github', 'linkedin']);
  });
});
