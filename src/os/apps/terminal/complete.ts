/*
 * Tab completion for the Console. A pure function.
 * It gives the new text for the input, or null when there is nothing to complete.
 * On null the component lets Tab move focus, so the Console never traps the keyboard.
 */
import type { Site } from '../../../content/site';
import { COMMAND_WORDS, SNAP_WORDS } from './interpret';
import { APPS, listInstruments } from './names';
import { buildTree, filePaths } from './tree';

/** First words that take an argument. They get a space after them. */
const TAKES_ARGUMENT = new Set(['quote', 'read', 'snap', 'lst']);

function firstWords(content: Site): string[] {
  return [
    ...COMMAND_WORDS,
    ...APPS.map((app) => app.mnemonic),
    ...listInstruments(content).map((item) => item.sym),
  ];
}

function argumentWords(command: string, content: Site): string[] {
  switch (command.toLowerCase()) {
    case 'quote':
    case 'lst':
      return listInstruments(content).map((item) => item.sym);
    case 'read':
      return filePaths(buildTree(content));
    case 'snap':
      return [...SNAP_WORDS];
    default:
      return [];
  }
}

/** Length of the start that every word shares, ignoring case. */
function sharedLength(words: readonly string[]): number {
  const first = (words[0] ?? '').toLowerCase();
  let length = first.length;
  for (const word of words) {
    const lower = word.toLowerCase();
    let index = 0;
    while (index < length && index < lower.length && lower[index] === first[index]) {
      index += 1;
    }
    length = index;
  }
  return length;
}

export function complete(input: string, content: Site): string | null {
  const text = input.trimStart();
  const parts = text.split(/\s+/);
  const partial = parts[parts.length - 1] ?? '';
  const before = parts.slice(0, -1);
  // Nothing typed for this word: there is no text to complete.
  if (partial === '' || before.length > 1) {
    return null;
  }

  const candidates =
    before.length === 0 ? firstWords(content) : argumentWords(before[0] ?? '', content);
  const seen = new Set<string>();
  const matches = candidates.filter((word) => {
    const lower = word.toLowerCase();
    if (!lower.startsWith(partial.toLowerCase()) || seen.has(lower)) {
      return false;
    }
    seen.add(lower);
    return true;
  });
  const first = matches[0];
  if (first === undefined) {
    return null;
  }

  const head = before.length === 0 ? '' : `${before[0]} `;
  let word: string;
  if (matches.length === 1) {
    const space = before.length === 0 && TAKES_ARGUMENT.has(first.toLowerCase()) ? ' ' : '';
    word = first + space;
  } else {
    const length = sharedLength(matches);
    if (length <= partial.length) {
      return null;
    }
    word = first.slice(0, length);
  }
  const completed = head + word;
  return completed === input ? null : completed;
}
