/*
 * The Console command interpreter. A pure function: a typed line and the content go in,
 * log lines and at most one action come out. The component carries out the action.
 *
 * The words come from shared/words.ts, the same table the Menu reads. In the Console a
 * bare section word prints that section, and "open WORD" or "WORD go" opens its window.
 * Case never matters.
 */
import type { Site } from '../../../content/site';
import {
  parseWords,
  unknownMessage,
  unknownThemeMessage,
  type DeskAction,
  type MenuTarget,
  type PrintId,
} from '../../shared/words';
import { ABOUT_PATH, EDUCATION_PATH, SKILLS_PATH } from '../../shared/deskTree';
import type { AppArgs, AppId } from '../../types';
import { appName, findInstrument } from './names';
import {
  TICKET_TITLE,
  bookLines,
  currentLines,
  linkLines,
  out,
  quoteLine,
  roleLines,
  tapeLines,
  ticketRows,
  type OutputLine,
} from './text';
import { buildTree, lookUp, treeLines } from './tree';

export type ConsoleAction =
  | { type: 'open'; app: AppId; args?: AppArgs }
  | { type: 'view'; view: 'plain' }
  | { type: 'clear' }
  | { type: 'copy' }
  /**
   * A window, theme or desk command that only the shell can carry out.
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

/** What the Console prints when it opens. */
export const INTRO: readonly string[] = [
  'RS Desk console. You do not need it: every section is also in the dock.',
  'Type a word and press Enter, for example competitions. Type help for the list.',
];

/** Printed after the log is cleared. */
export const CLEARED = 'Cleared. Type help for the list.';

/** Printed by "copy". */
export const COPIED = 'Address copied.';
export const COPY_FAILED = 'Copy failed. Select the address in the Contact window.';

/** Width of the command cell in help. */
const COMMAND_CELL = 16;

type HelpRow = string | readonly [string, string];

/** Help: section names, then rows of a command and what it does. */
const HELP_ROWS: readonly HelpRow[] = [
  'Words',
  ['projects', 'list every project (also: book)'],
  ['competitions', 'list every competition (also: results, tape)'],
  ['experience', 'list every role (also: seats, internships)'],
  ['contact', 'email address and links (also: links)'],
  ['profile', 'a short card (also: ticket)'],
  ['now', 'work in progress (also: current)'],
  ['education', 'schools, course and grades (also: grades)'],
  ['skills', 'the skills list'],
  ['copy', 'copy the email address'],
  'Windows',
  ['open NAME', 'open a window, for example open chess'],
  ['', '(NAME GO also works)'],
  ['close, next', 'close or switch windows (also: prev)'],
  ['float, tile', 'lift the window out, or tile every window'],
  ['snap SIDE', 'left, right, full or restore'],
  ['reset', 'close everything and show the start layout'],
  'Files',
  ['files, ls', 'the file tree'],
  ['record', 'open the folder with the bio, education and awards'],
  ['read PATH', 'print a file, for example read contact.txt (also: cat)'],
  ['quote CODE', 'one line on a project, for example quote MMSIM'],
  'Desk',
  ['theme NAME', 'dark, light, ledger or contrast'],
  ['dark, light', 'the same in one word (also: ledger, contrast)'],
  ['plain', 'show every section on one page'],
  ['clear', 'clear this console (also: flat)'],
  'Up and Down recall commands. Tab completes a word.',
];

/** Help as plain text, one string per line. */
export const HELP: readonly string[] = HELP_ROWS.map((row) =>
  typeof row === 'string' ? row : `  ${row[0].padEnd(COMMAND_CELL)}${row[1]}`,
);

/** Help as log lines. Each row keeps its two cells, so the log can draw them as columns. */
export function helpLines(): OutputLine[] {
  return HELP_ROWS.map((row, index) =>
    typeof row === 'string' ? out(row) : { text: HELP[index] ?? '', cells: row },
  );
}

/** The profile card. The log draws it as a card. */
export function profileLines(content: Site): OutputLine[] {
  return [{ text: TICKET_TITLE, ticket: ticketRows(content) }];
}

/** "about" alone: it can mean the person or the site, so name both. */
export function aboutLines(content: Site): OutputLine[] {
  const rows: Array<readonly [string, string]> = [
    ['summary', `${content.identity.name}: results, bio and contact`],
    ['education', 'schools, course and grades'],
    ['about this site', 'how this site is built'],
  ];
  return [
    out(`"about" can mean ${content.identity.name} or this site. Type one of these:`),
    ...rows.map((row) => ({ text: `  ${row[0].padEnd(COMMAND_CELL)}${row[1]}`, cells: row })),
  ];
}

function shell(input: string): CommandResult {
  return { lines: [], action: { type: 'shell', input } };
}

function printLines(id: PrintId, content: Site): CommandResult {
  switch (id) {
    case 'projects':
      return { lines: bookLines(content) };
    case 'competitions':
      return { lines: tapeLines(content) };
    case 'roles':
      return { lines: roleLines(content) };
    case 'contact':
      return { lines: linkLines(content) };
    case 'profile':
      return { lines: profileLines(content) };
    case 'now':
      return { lines: currentLines(content) };
    case 'files':
      return { lines: treeLines(buildTree(content)).map(out) };
    case 'about':
      return readFile(content, ABOUT_PATH);
    case 'aboutWhich':
      return { lines: aboutLines(content) };
    case 'education':
      return readFile(content, EDUCATION_PATH);
    case 'skills':
      return readFile(content, SKILLS_PATH);
    case 'help':
      return { lines: helpLines() };
    case 'console':
      return { lines: [out(`You are in the ${appName('terminal')}.`)] };
    case 'clear':
      return { lines: [], action: { type: 'clear' } };
    case 'sprt':
      return { lines: [], action: { type: 'sprt' } };
    default:
      return { lines: [] };
  }
}

function noProject(code: string): CommandResult {
  return {
    lines: [out(`No project with the code "${code.toUpperCase()}". Type projects for the list.`)],
  };
}

function openProject(content: Site, code: string): CommandResult {
  const instrument = findInstrument(content, code);
  if (!instrument) {
    return noProject(code);
  }
  return {
    lines: [out(`Opened ${instrument.project.name}.`)],
    action: { type: 'open', app: 'viewer', args: { sym: instrument.sym } },
  };
}

function readFile(content: Site, path: string): CommandResult {
  if (path === '') {
    return { lines: [out('read needs a path. Example: read contact.txt.')] };
  }
  const found = lookUp(buildTree(content), path);
  if (found.kind === 'file') {
    return { lines: found.file.lines };
  }
  if (found.kind === 'folder') {
    return { lines: [out(`"${path}" is a folder. Type files for the tree.`)] };
  }
  return { lines: [out(`No file at "${path}". Type files for the tree.`)] };
}

function openTarget(target: Extract<MenuTarget, { type: 'open' }>): CommandResult {
  const name =
    target.appId === 'viewer' && target.args?.path ? target.args.path : appName(target.appId);
  return {
    lines: [out(`Opened ${name}.`)],
    action: target.args
      ? { type: 'open', app: target.appId, args: target.args }
      : { type: 'open', app: target.appId },
  };
}

function deskAction(action: DeskAction): CommandResult {
  switch (action) {
    case 'copy':
      return { lines: [], action: { type: 'copy' } };
    case 'plain':
      return { lines: [out('Opening the plain view.')], action: { type: 'view', view: 'plain' } };
    case 'help':
      return { lines: helpLines() };
    default:
      // reset, dark, light, next, prev, close and tile: the shell does them and replies.
      return shell(action);
  }
}

/** Run one typed line. An empty line gives no lines and no action. */
export function interpret(input: string, content: Site): CommandResult {
  const parsed = parseWords(input);
  switch (parsed.kind) {
    case 'empty':
      return { lines: [] };
    case 'project':
      return openProject(content, parsed.code);
    case 'quote': {
      if (parsed.code === '') {
        return { lines: [out('quote needs a project code. Example: quote MMSIM.')] };
      }
      const instrument = findInstrument(content, parsed.code);
      return instrument ? { lines: [quoteLine(instrument)] } : noProject(parsed.code);
    }
    case 'read':
      return readFile(content, parsed.path);
    case 'snap':
      return parsed.side === '' || !['left', 'right', 'full', 'restore'].includes(parsed.side)
        ? { lines: [out('snap takes left, right, full or restore.')] }
        : shell(`snap ${parsed.side}`);
    case 'open':
      return { lines: [out('open needs a name. Example: open chess.')] };
    case 'theme':
      return { lines: [out(unknownThemeMessage(parsed.name))] };
    case 'unknown':
      return { lines: [out(unknownMessage(parsed))] };
    case 'entry': {
      const { entry, open } = parsed;
      if (entry.print && !(open && entry.menu.type !== 'none')) {
        return printLines(entry.print, content);
      }
      if (entry.menu.type === 'open') {
        return openTarget(entry.menu);
      }
      if (entry.menu.type === 'desk') {
        return deskAction(entry.menu.action);
      }
      return entry.print ? printLines(entry.print, content) : { lines: [] };
    }
    default:
      return { lines: [] };
  }
}

/** The line to print when no shell answered a window or theme command. */
export function noAnswerLine(input: string): OutputLine {
  return out(`The desk did not answer "${input}". Use the window buttons or the status bar.`);
}
