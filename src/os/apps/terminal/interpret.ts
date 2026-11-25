/*
 * The Console command interpreter. A pure function: a typed line and the content go in,
 * log lines and at most one action come out. The component carries out the action.
 *
 * Order of matching. Without GO: commands first, then app mnemonics, watchlist symbols
 * and app ids. With GO at the end: apps and symbols first, then commands.
 * So "tape" prints the results and "TAPE GO" opens the Tape app. Case never matters.
 */
import type { Site } from '../../../content/site';
import type { AppArgs, AppId } from '../../types';
import { APPS, LISTING_ID, LISTING_MNEMONIC, appName, findInstrument } from './names';
import {
  TICKET_TITLE,
  bookLines,
  currentLines,
  introLines,
  linkLines,
  out,
  quoteLine,
  tapeLines,
  ticketRows,
  type OutputLine,
} from './text';
import { buildTree, lookUp, treeLines } from './tree';

export type ConsoleAction =
  | { type: 'open'; app: AppId; args?: AppArgs }
  | { type: 'view'; view: 'plain' }
  | { type: 'clear' }
  /**
   * A window or theme command that only the shell can carry out.
   * The component sends `input` to the shell and prints the reply.
   */
  | { type: 'shell'; input: string }
  | { type: 'sprt' };

export interface CommandResult {
  lines: OutputLine[];
  action?: ConsoleAction;
}

/** The prompt of the Console. It starts each echoed line. */
export const PROMPT = 'desk:/ >';

/** The line under the ticket. It closes the first screen of the Console. */
export const READY = 'Type help for the list. Try MM GO or CHESS GO.';

/** The command the Console runs once when it opens. */
export const BOOT_COMMAND = 'ticket';

export const HELP: readonly string[] = [
  'Commands',
  '  help          this list',
  '  ticket        the desk ticket: role, results, stack, links',
  '  intro         name and headline',
  '  current       work in progress',
  '  links         email, GitHub, LinkedIn',
  '  book          the watchlist: each instrument and its last figure',
  '  quote SYM     one line on an instrument. Example: quote MMSIM',
  '  tape          competition results, newest first',
  '  files         the file tree',
  '  read PATH     print a file. Example: read wire.txt',
  '  NAME GO       open an app: TS CLI CAB TAPE MM CHESS ORB MAIL, or LST SYM',
  '  next, prev    switch window',
  '  close         close the focused window',
  '  snap SIDE     left, right, full or restore',
  '  tile          arrange open windows side by side',
  '  desk, paper   switch theme',
  '  plain         open the plain view',
  '  flat          clear this console',
  'Tab leaves the console. Up and Down recall commands.',
];

/** Commands that take no argument and need nothing but the content. */
const PRINTERS: Readonly<Record<string, (content: Site) => OutputLine[]>> = {
  help: () => HELP.map(out),
  ticket: ticketLines,
  intro: introLines,
  current: currentLines,
  links: linkLines,
  book: bookLines,
  tape: tapeLines,
  files: (content) => treeLines(buildTree(content)).map(out),
};

/** The desk ticket and the line under it. The log draws the first line as a card. */
export function ticketLines(content: Site): OutputLine[] {
  return [{ text: TICKET_TITLE, ticket: ticketRows(content) }, out(READY)];
}

function shell(input: string): CommandResult {
  return { lines: [], action: { type: 'shell', input } };
}

/** Commands that take no argument and end in an action. */
const SIMPLE_ACTIONS: Readonly<Record<string, () => CommandResult>> = {
  next: () => shell('next'),
  prev: () => shell('prev'),
  close: () => shell('close'),
  tile: () => shell('tile'),
  desk: () => shell('desk'),
  paper: () => shell('paper'),
  plain: () => ({
    lines: [out('Opening the plain view.')],
    action: { type: 'view', view: 'plain' },
  }),
  flat: () => ({ lines: [], action: { type: 'clear' } }),
  clear: () => ({ lines: [], action: { type: 'clear' } }),
  // Not in help. See sprt.ts.
  sprt: () => ({ lines: [], action: { type: 'sprt' } }),
};

/** Sides that snap takes. Also used by Tab completion. */
export const SNAP_WORDS: readonly string[] = ['left', 'right', 'full', 'restore'];

/** Every command in help, in help order, plus the alias "clear". */
export const COMMAND_WORDS: readonly string[] = [
  'help',
  'ticket',
  'intro',
  'current',
  'links',
  'book',
  'quote',
  'tape',
  'files',
  'read',
  'next',
  'prev',
  'close',
  'snap',
  'tile',
  'desk',
  'paper',
  'plain',
  'flat',
  'clear',
];

function noInstrument(sym: string): CommandResult {
  return { lines: [out(`No instrument "${sym.toUpperCase()}". Type book for the list.`)] };
}

function openListing(content: Site, sym: string): CommandResult {
  const instrument = findInstrument(content, sym);
  if (!instrument) {
    return noInstrument(sym);
  }
  return {
    lines: [out(`Opened ${appName(LISTING_ID)}: ${instrument.sym}.`)],
    action: { type: 'open', app: LISTING_ID, args: { sym: instrument.sym } },
  };
}

function openApp(id: AppId): CommandResult {
  return { lines: [out(`Opened ${appName(id)}.`)], action: { type: 'open', app: id } };
}

function runCommand(words: readonly string[], content: Site): CommandResult | null {
  const name = (words[0] ?? '').toLowerCase();
  const rest = words.slice(1).join(' ');

  if (name === 'quote') {
    if (rest === '') {
      return { lines: [out('quote needs a symbol. Example: quote MMSIM.')] };
    }
    const instrument = findInstrument(content, rest);
    return instrument ? { lines: [quoteLine(instrument)] } : noInstrument(rest);
  }

  if (name === 'read') {
    if (rest === '') {
      return { lines: [out('read needs a path. Example: read wire.txt.')] };
    }
    const found = lookUp(buildTree(content), rest);
    if (found.kind === 'file') {
      return { lines: found.file.lines };
    }
    if (found.kind === 'folder') {
      return { lines: [out(`"${rest}" is a folder. Type files for the tree.`)] };
    }
    return { lines: [out(`No file at "${rest}". Type files for the tree.`)] };
  }

  if (name === 'snap') {
    const side = rest.toLowerCase();
    if (!SNAP_WORDS.includes(side)) {
      return { lines: [out('snap takes left, right, full or restore.')] };
    }
    return shell(`snap ${side}`);
  }

  // Everything below takes no argument.
  if (words.length !== 1) {
    return null;
  }
  if (Object.hasOwn(PRINTERS, name)) {
    return { lines: PRINTERS[name]?.(content) ?? [] };
  }
  if (Object.hasOwn(SIMPLE_ACTIONS, name)) {
    return SIMPLE_ACTIONS[name]?.() ?? null;
  }
  return null;
}

function openByName(words: readonly string[], content: Site): CommandResult | null {
  const first = words[0] ?? '';
  const upper = first.toUpperCase();

  if (upper === LISTING_MNEMONIC || first.toLowerCase() === LISTING_ID) {
    if (words.length === 1) {
      return { lines: [out('LST needs a symbol. Example: LST MMSIM GO.')] };
    }
    return openListing(content, words.slice(1).join(' '));
  }

  if (words.length !== 1) {
    return null;
  }
  const byMnemonic = APPS.find((app) => app.mnemonic === upper);
  if (byMnemonic) {
    return openApp(byMnemonic.id);
  }
  // A bare symbol opens its Listing, unless an app owns the word (CHESS).
  if (findInstrument(content, first)) {
    return openListing(content, first);
  }
  const byId = APPS.find((app) => app.id === first.toLowerCase());
  return byId ? openApp(byId.id) : null;
}

/** Run one typed line. An empty line gives no lines and no action. */
export function interpret(input: string, content: Site): CommandResult {
  const typed = input.trim().replace(/\s+/g, ' ');
  if (typed === '') {
    return { lines: [] };
  }
  const tokens = typed.split(' ');
  const hasGo = tokens.length > 1 && tokens[tokens.length - 1]?.toUpperCase() === 'GO';
  const words = hasGo ? tokens.slice(0, -1) : tokens;

  const result = hasGo
    ? (openByName(words, content) ?? runCommand(words, content))
    : (runCommand(words, content) ?? openByName(words, content));

  return result ?? { lines: [out(`"${typed}" is not a listed symbol or command. Type help.`)] };
}

/** The line to print when no shell answered a window or theme command. */
export function noAnswerLine(input: string): OutputLine {
  return out(`The desk did not answer "${input}". Use the window buttons or the status bar.`);
}
