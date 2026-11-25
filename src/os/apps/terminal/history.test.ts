import { describe, expect, it } from 'vitest';
import { EMPTY_HISTORY, newer, older, record, type History } from './history';

function filled(...commands: string[]): History {
  return commands.reduce(record, EMPTY_HISTORY);
}

describe('history', () => {
  it('records commands, oldest first', () => {
    expect(filled('help', 'tape').entries).toEqual(['help', 'tape']);
  });

  it('skips blank lines and an exact repeat of the last command', () => {
    expect(filled('help', '   ', 'help', 'tape', 'help').entries).toEqual(['help', 'tape', 'help']);
  });

  it('keeps the newest 100 commands', () => {
    const many = Array.from({ length: 130 }, (_, index) => `quote ${index}`);
    const history = filled(...many);
    expect(history.entries).toHaveLength(100);
    expect(history.entries[0]).toBe('quote 30');
    expect(history.entries[99]).toBe('quote 129');
  });

  it('gives null for Up and Down when there is nothing to recall', () => {
    expect(older(EMPTY_HISTORY, 'draft')).toBeNull();
    expect(newer(EMPTY_HISTORY)).toBeNull();
    expect(newer(filled('help'))).toBeNull();
  });

  it('walks back with Up and stops at the oldest command', () => {
    const first = older(filled('help', 'tape', 'book'), '');
    expect(first?.value).toBe('book');
    const second = first && older(first.history, first.value);
    expect(second?.value).toBe('tape');
    const third = second && older(second.history, second.value);
    expect(third?.value).toBe('help');
    const fourth = third && older(third.history, third.value);
    expect(fourth?.value).toBe('help');
    expect(fourth?.history.index).toBe(0);
  });

  it('walks forward with Down and gives the draft back at the end', () => {
    const up1 = older(filled('help', 'tape'), 'quo');
    const up2 = up1 && older(up1.history, up1.value);
    expect(up2?.value).toBe('help');
    const down1 = up2 && newer(up2.history);
    expect(down1?.value).toBe('tape');
    const down2 = down1 && newer(down1.history);
    expect(down2?.value).toBe('quo');
    expect(down2?.history.index).toBeNull();
    expect(down2 && newer(down2.history)).toBeNull();
  });

  it('starts from the newest command again after a command is run', () => {
    const up = older(filled('help', 'tape'), '');
    const back = up && older(up.history, up.value);
    const after = record(back?.history ?? EMPTY_HISTORY, 'book');
    expect(after.index).toBeNull();
    expect(older(after, '')?.value).toBe('book');
  });

  it('does not change the state it is given', () => {
    const history = filled('help');
    const copy = JSON.stringify(history);
    older(history, 'x');
    record(history, 'tape');
    expect(JSON.stringify(history)).toBe(copy);
  });
});
