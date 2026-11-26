/*
 * One word list for the Menu and the Console.
 *
 * parseWords() reads a typed line and says what it names. It does nothing itself:
 * shell/commands.ts turns the answer into a desk effect for the Menu, and
 * apps/terminal/interpret.ts turns it into lines and an action for the Console.
 *
 * Rules:
 *   Matching ignores case. A phrase of two or more words ("market maker") is looked up whole.
 *   "open WORD" and "WORD go" open that word's window in both places.
 *   An app name wins over a project code, so "chess" opens Chess.
 *   An unknown word of 3 letters or more gets a suggestion when one known word is
 *   within 2 edits (Damerau-Levenshtein).
 */
import { getApp, registry } from '../registry';
import type { AppArgs, AppId } from '../types';
import { ABOUT_PATH, EDUCATION_PATH, RECORD_PATH, SKILLS_PATH } from './deskTree';
import { findInstrument } from './instruments';

/** Things the desk does that are not "open a window". */
export type DeskAction =
  | 'copy'
  | 'plain'
  | 'reset'
  | 'help'
  | 'dark'
  | 'light'
  | 'ledger'
  | 'contrast'
  /** Open the Theme panel. */
  | 'themes'
  | 'float'
  | 'next'
  | 'prev'
  | 'close'
  | 'tile';

/** What the Menu does with a word. "none" means the word works in the Console only. */
export type MenuTarget =
  | { type: 'open'; appId: AppId; args?: AppArgs }
  | { type: 'desk'; action: DeskAction }
  | { type: 'none' };

/** What the Console prints for a word, when it prints instead of opening a window. */
export type PrintId =
  | 'projects'
  | 'competitions'
  | 'roles'
  | 'contact'
  | 'profile'
  | 'now'
  | 'files'
  | 'about'
  /** "about" alone: the two places it can mean, the person or the site. */
  | 'aboutWhich'
  | 'education'
  | 'skills'
  | 'help'
  | 'console'
  | 'clear'
  | 'sprt';

export interface WordEntry {
  /** Every word or phrase that names this entry, in lower case. The first is the main one. */
  words: readonly string[];
  menu: MenuTarget;
  /** What the Console prints. Without it the Console does what the Menu does. */
  print?: PrintId;
  /** Not offered as a suggestion or a completion. */
  hidden?: boolean;
}

/** Arguments that open the Summary on its Projects section. */
export const PROJECTS_ARGS: AppArgs = { section: 'projects' };

/** Extra words for each app, after its name, its tag and its id. */
const APP_WORDS: Partial<Record<AppId, { words: readonly string[]; print?: PrintId }>> = {
  home: { words: ['home'] },
  results: { words: ['results'], print: 'competitions' },
  experience: { words: ['seats', 'roles', 'internship', 'internships'], print: 'roles' },
  contact: { words: ['email', 'links'], print: 'contact' },
  terminal: { words: ['terminal'], print: 'console' },
  files: { words: ['ls'], print: 'files' },
};

/** The Reader opens only with something to show, so it has no word of its own. */
const NO_WORD: ReadonlySet<AppId> = new Set<AppId>(['viewer']);

function appEntries(): WordEntry[] {
  return registry
    .filter((app) => !NO_WORD.has(app.id))
    .map((app) => {
      const extra = APP_WORDS[app.id];
      const words = [app.title, app.mnemonic, app.id, ...(extra?.words ?? [])].map((word) =>
        word.toLowerCase(),
      );
      const entry: WordEntry = {
        words: [...new Set(words)],
        menu: { type: 'open', appId: app.id },
      };
      return extra?.print ? { ...entry, print: extra.print } : entry;
    });
}

function desk(action: DeskAction): MenuTarget {
  return { type: 'desk', action };
}

/** The whole table, apps first. */
export const WORDS: readonly WordEntry[] = [
  ...appEntries(),
  { words: ['projects', 'book'], menu: { type: 'open', appId: 'home', args: PROJECTS_ARGS }, print: 'projects' },
  // "about" means the person or the site. The Menu opens the Summary and lists both.
  // The Console names both.
  { words: ['about'], menu: { type: 'open', appId: 'home' }, print: 'aboutWhich' },
  {
    words: ['education', 'grades', 'school', 'degree'],
    menu: { type: 'open', appId: 'viewer', args: { path: EDUCATION_PATH } },
    print: 'education',
  },
  {
    words: ['skills'],
    menu: { type: 'open', appId: 'viewer', args: { path: SKILLS_PATH } },
    print: 'skills',
  },
  { words: ['record'], menu: { type: 'open', appId: 'files', args: { path: RECORD_PATH } } },
  { words: ['profile', 'ticket'], menu: { type: 'open', appId: 'home' }, print: 'profile' },
  { words: ['now', 'current'], menu: { type: 'open', appId: 'home' }, print: 'now' },
  {
    words: ['about this site', 'colophon'],
    menu: { type: 'open', appId: 'viewer', args: { path: ABOUT_PATH } },
    print: 'about',
  },
  { words: ['copy'], menu: desk('copy') },
  { words: ['plain', 'print', 'cv', 'resume'], menu: desk('plain') },
  { words: ['reset', 'tidy'], menu: desk('reset') },
  { words: ['help', '?'], menu: desk('help'), print: 'help' },
  { words: ['dark', 'desk', 'theme dark', 'teletext'], menu: desk('dark') },
  { words: ['light', 'paper', 'theme light'], menu: desk('light') },
  { words: ['ledger', 'theme ledger'], menu: desk('ledger') },
  {
    words: ['contrast', 'high contrast', 'theme contrast', 'theme high contrast', 'blackout'],
    menu: desk('contrast'),
  },
  { words: ['theme', 'themes'], menu: desk('themes') },
  { words: ['next'], menu: desk('next') },
  { words: ['prev'], menu: desk('prev') },
  { words: ['close'], menu: desk('close') },
  { words: ['float'], menu: desk('float') },
  { words: ['tile'], menu: desk('tile') },
  { words: ['clear', 'flat'], menu: { type: 'none' }, print: 'clear' },
  // Not in help. See apps/terminal/sprt.ts.
  { words: ['sprt'], menu: { type: 'none' }, print: 'sprt', hidden: true },
];

/** Words that take an argument. */
export const ARGUMENT_WORDS: readonly string[] = ['open', 'quote', 'read', 'cat', 'snap'];

/** Sides that "snap" takes. Left and right move a tile first or last. */
export const SNAP_SIDES: readonly string[] = ['left', 'right', 'full', 'restore'];

/** The names "theme" takes, for replies. */
export const THEME_NAMES = 'dark, light, ledger or contrast';

/** The reply to "theme" with a name nobody knows. */
export function unknownThemeMessage(name: string): string {
  return `No theme "${name}". theme takes ${THEME_NAMES}.`;
}

/** Find the entry a word or phrase names. The match ignores case and extra spaces. */
export function findWord(text: string): WordEntry | undefined {
  const wanted = text.trim().toLowerCase().replace(/\s+/g, ' ');
  return WORDS.find((entry) => entry.words.includes(wanted));
}

/** The entry of an app. */
export function entryForApp(id: AppId): WordEntry | undefined {
  return WORDS.find((entry) => entry.menu.type === 'open' && entry.menu.appId === id && !entry.menu.args);
}

/** Every word that opens an app with no arguments, for example "summary", "ts" and "about". */
export function wordsForApp(id: AppId): string[] {
  return WORDS.filter(
    (entry) => entry.menu.type === 'open' && entry.menu.appId === id && !entry.menu.args,
  ).flatMap((entry) => entry.words);
}

/** Every word a visitor may be told about: for suggestions and Tab completion. */
export function knownWords(): string[] {
  return [...WORDS.filter((entry) => !entry.hidden).flatMap((entry) => entry.words), ...ARGUMENT_WORDS];
}

export type Parsed =
  | { kind: 'empty' }
  /** A word from the table. `open` is true when it came with "open" or "go". */
  | { kind: 'entry'; entry: WordEntry; open: boolean }
  /** A project code, in capitals. */
  | { kind: 'project'; code: string }
  | { kind: 'open'; name: '' }
  | { kind: 'quote'; code: string }
  | { kind: 'read'; path: string }
  | { kind: 'snap'; side: string }
  /** "theme" and a name that is not a theme. */
  | { kind: 'theme'; name: string }
  | { kind: 'unknown'; typed: string; suggestion?: string };

/** Read one typed line. */
export function parseWords(input: string): Parsed {
  const typed = input.trim().replace(/\s+/g, ' ');
  if (typed === '') {
    return { kind: 'empty' };
  }
  let tokens = typed.split(' ');
  const lower = () => tokens.map((token) => token.toLowerCase());
  let open = false;
  if (tokens.length > 1 && lower()[tokens.length - 1] === 'go') {
    tokens = tokens.slice(0, -1);
    open = true;
  }
  if (lower()[0] === 'open') {
    if (tokens.length === 1) {
      return { kind: 'open', name: '' };
    }
    tokens = tokens.slice(1);
    open = true;
  }

  const head = lower()[0] ?? '';
  const rest = tokens.slice(1).join(' ');
  if (!open) {
    if (head === 'quote') {
      return { kind: 'quote', code: rest.toUpperCase() };
    }
    if (head === 'read' || head === 'cat') {
      return { kind: 'read', path: rest };
    }
    if (head === 'snap') {
      return { kind: 'snap', side: rest.toLowerCase() };
    }
  }

  const phrase = tokens.join(' ');
  const entry = findWord(phrase);
  if (entry) {
    return { kind: 'entry', entry, open };
  }
  if (!open && head === 'theme' && tokens.length > 1) {
    return { kind: 'theme', name: rest.toLowerCase() };
  }
  if (tokens.length === 1) {
    const instrument = findInstrument(phrase);
    if (instrument) {
      return { kind: 'project', code: instrument.sym };
    }
  }
  const suggestion = tokens.length === 1 ? suggest(phrase) : undefined;
  return suggestion ? { kind: 'unknown', typed, suggestion } : { kind: 'unknown', typed };
}

/** The reply to a word nobody knows. */
export function unknownMessage(parsed: { typed: string; suggestion?: string }): string {
  const start = `No command "${parsed.typed}".`;
  return parsed.suggestion
    ? `${start} Did you mean "${parsed.suggestion}"? Type help for the list.`
    : `${start} Type help for the list.`;
}

/**
 * Edit distance with adjacent swaps (the optimal string alignment form of Damerau-Levenshtein).
 * "chss" to "chess" is 1. "cehss" to "chess" is 1.
 */
export function editDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d: number[][] = Array.from({ length: rows }, (_, i) =>
    Array.from({ length: cols }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const row = d[i] as number[];
      const above = d[i - 1] as number[];
      let best = Math.min((above[j] as number) + 1, (row[j - 1] as number) + 1, (above[j - 1] as number) + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, ((d[i - 2] as number[])[j - 2] as number) + 1);
      }
      row[j] = best;
    }
  }
  return (d[a.length] as number[])[b.length] as number;
}

/** The closest known word within 2 edits, for a typed word of 3 letters or more. */
export function suggest(word: string): string | undefined {
  const typed = word.toLowerCase();
  if (typed.length < 3) {
    return undefined;
  }
  let best: { word: string; distance: number } | undefined;
  for (const known of knownWords()) {
    if (known.length < 3 || known.includes(' ')) {
      continue;
    }
    const distance = editDistance(typed, known);
    if (distance <= 2 && (!best || distance < best.distance)) {
      best = { word: known, distance };
    }
  }
  return best?.word;
}

/** The name of what a Menu target opens, for the reply "Opened ...". */
export function openedName(target: Extract<MenuTarget, { type: 'open' }>): string {
  return target.appId === 'viewer' && target.args?.path ? target.args.path : getApp(target.appId).title;
}
