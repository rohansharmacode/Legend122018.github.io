/*
 * The Menu's command line. runCommand turns typed text into one effect and one line of reply.
 * It is pure: Shell.tsx carries out the effect. The words come from shared/words.ts, the
 * same table the Console reads.
 *
 * Any app can send the same text to the shell with sendShellCommand, for example the
 * Console for "next", "close", "float", "tile", "snap left", "reset" or "ledger". The reply
 * comes back as a string.
 */
import { getApp } from '../registry';
import { findNode } from '../shared/deskTree';
import { findInstrument } from '../shared/instruments';
import {
  SNAP_SIDES,
  findWord,
  openedName,
  parseWords,
  unknownMessage,
  unknownThemeMessage,
  wordsForApp,
  type DeskAction,
  type MenuTarget,
} from '../shared/words';
import type { AppArgs, AppId } from '../types';
import { DOCK_APPS } from './dockOrder';
import { THEMES, themeMessage, type Theme } from './themes';
import { topWindow, type Place, type WmState } from './wm';

export type { Theme } from './themes';

export type Effect =
  | { type: 'open'; appId: AppId; args?: AppArgs }
  | { type: 'focus'; id: string }
  | { type: 'close'; id: string }
  | { type: 'place'; id: string; place: Place }
  | { type: 'float'; id: string }
  | { type: 'tile' }
  | { type: 'theme'; theme: Theme }
  /** Open the Theme panel. */
  | { type: 'themes' }
  | { type: 'plain' }
  | { type: 'help' }
  | { type: 'reset' }
  | { type: 'copy' };

export interface CommandResult {
  message: string;
  effect?: Effect;
}

/** The app that shows one project or one file. */
export const READER_APP: AppId = 'viewer';

/** Said when the desk is reset, by any route. */
export const RESET_MESSAGE = 'Desk reset. The Summary is open.';

/** "snap left" and "snap right" move a tile first or last. */
const SNAP_WORDS: Record<string, Place> = {
  left: 'first',
  right: 'last',
  full: 'max',
  restore: 'restore',
};

function openProject(code: string): CommandResult {
  const instrument = findInstrument(code);
  if (!instrument) {
    return {
      message: `No project with the code "${code}". The Projects table in the ${getApp('home').title} lists every code.`,
    };
  }
  return {
    message: `Opened ${instrument.project.name}.`,
    effect: { type: 'open', appId: READER_APP, args: { sym: instrument.sym } },
  };
}

function openTarget(target: Extract<MenuTarget, { type: 'open' }>): CommandResult {
  const effect: Effect = target.args
    ? { type: 'open', appId: target.appId, args: target.args }
    : { type: 'open', appId: target.appId };
  return { message: `Opened ${openedName(target)}.`, effect };
}

/**
 * Run one line of text against the current windows.
 * `from` is the window that sent the command, if any. Window commands then act on the
 * top window that is not the sender, so the Console can steer the window behind it.
 */
export function runCommand(input: string, state: WmState, from?: string): CommandResult {
  const parsed = parseWords(input);
  switch (parsed.kind) {
    case 'empty':
      return { message: '' };
    case 'project':
      return openProject(parsed.code);
    case 'quote':
      return parsed.code
        ? openProject(parsed.code)
        : { message: 'quote needs a project code. Example: quote MMSIM.' };
    case 'read': {
      if (!parsed.path) {
        return { message: 'read needs a path. Example: read contact.txt.' };
      }
      const node = findNode(parsed.path);
      if (!node || node.kind === 'folder') {
        return { message: `No file at "${parsed.path}". Open ${getApp('files').title} for the list.` };
      }
      return openTarget({ type: 'open', appId: READER_APP, args: { path: node.path } });
    }
    case 'snap':
      return snapCommand(parsed.side, state, from);
    case 'open':
      return { message: 'open needs a name. Example: open chess.' };
    case 'theme':
      return { message: unknownThemeMessage(parsed.name) };
    case 'unknown':
      return { message: unknownMessage(parsed) };
    case 'entry': {
      const { menu } = parsed.entry;
      if (menu.type === 'open') {
        return openTarget(menu);
      }
      if (menu.type === 'desk') {
        return deskAction(menu.action, state, from);
      }
      // A word for the Console only, such as "clear".
      return { message: unknownMessage({ typed: input.trim() }) };
    }
    default:
      return { message: '' };
  }
}

/** The window a window command acts on: the top one that did not send it. */
function targetWindow(state: WmState, from: string | undefined) {
  const others = state.windows.filter((win) => win.id !== from);
  return (
    others.reduce<(typeof others)[number] | undefined>(
      (top, win) => (!top || win.z > top.z ? win : top),
      undefined,
    ) ?? topWindow(state)
  );
}

function snapCommand(side: string, state: WmState, from: string | undefined): CommandResult {
  const place = SNAP_SIDES.includes(side) ? SNAP_WORDS[side] : undefined;
  if (!place) {
    return { message: 'snap takes left, right, full or restore.' };
  }
  const target = targetWindow(state, from);
  if (!target) {
    return { message: 'No open windows.' };
  }
  const name = target.title;
  const said: Record<Place, string> = {
    first: `Moved ${name} to the first place.`,
    last: `Moved ${name} to the last place.`,
    max: `Maximised ${name}.`,
    restore: `Restored ${name}.`,
  };
  return { message: said[place], effect: { type: 'place', id: target.id, place } };
}

/** The theme each theme word picks. */
const THEME_ACTIONS: Partial<Record<DeskAction, Theme>> = {
  dark: 'desk',
  light: 'paper',
  ledger: 'ledger',
  contrast: 'contrast',
};

function deskAction(action: DeskAction, state: WmState, from: string | undefined): CommandResult {
  switch (action) {
    case 'copy':
      return { message: 'Copying the address.', effect: { type: 'copy' } };
    case 'plain':
      return { message: 'Opening the plain view.', effect: { type: 'plain' } };
    case 'reset':
      return { message: RESET_MESSAGE, effect: { type: 'reset' } };
    case 'help':
      return { message: 'Opened Help.', effect: { type: 'help' } };
    case 'dark':
    case 'light':
    case 'ledger':
    case 'contrast': {
      const theme = THEME_ACTIONS[action] ?? 'desk';
      return { message: themeMessage(theme), effect: { type: 'theme', theme } };
    }
    case 'themes':
      return { message: 'Opened Theme.', effect: { type: 'themes' } };
    case 'float': {
      const target = targetWindow(state, from);
      if (!target) {
        return { message: 'No open windows.' };
      }
      if (target.mode === 'floating' && !target.max) {
        return { message: `${target.title} already floats. Type tile to put it back.` };
      }
      return { message: `Floated ${target.title}.`, effect: { type: 'float', id: target.id } };
    }
    case 'next':
    case 'prev': {
      const count = state.windows.length;
      const top = topWindow(state);
      if (!top) {
        return { message: 'No open windows.' };
      }
      const step = action === 'next' ? 1 : -1;
      const next = state.windows[(state.windows.indexOf(top) + step + count) % count] ?? top;
      return { message: `Focus: ${next.title}.`, effect: { type: 'focus', id: next.id } };
    }
    case 'close': {
      const target = targetWindow(state, from);
      if (!target) {
        return { message: 'No open windows.' };
      }
      return { message: `Closed ${target.title}.`, effect: { type: 'close', id: target.id } };
    }
    case 'tile': {
      const count = state.windows.length;
      if (count === 0) {
        return { message: 'No open windows.' };
      }
      return {
        message: `Tiled ${count} ${count === 1 ? 'window' : 'windows'}.`,
        effect: { type: 'tile' },
      };
    }
    default:
      return { message: '' };
  }
}

/** One entry of the Menu list. */
export interface MenuEntry {
  /** The plain name, for example "Competitions". */
  name: string;
  /** The desk tag, for example "TAPE". Empty for entries without one. */
  tag: string;
  /** The word that runs the entry. */
  word: string;
  /** Every word that names the entry, in lower case. The list filter reads these. */
  words: readonly string[];
  appId?: AppId;
}

function wordsFor(word: string): readonly string[] {
  return findWord(word)?.words ?? [word];
}

/** The word that picks each theme from the Menu. */
const THEME_WORDS: Record<Theme, string> = {
  desk: 'theme dark',
  paper: 'theme light',
  ledger: 'theme ledger',
  contrast: 'theme high contrast',
};

/**
 * The dock apps in dock order, then the sections that live inside other windows
 * (Projects, Education, Skills, About this site), then Plain view, Reset desk,
 * the four themes and Help.
 */
export function menuEntries(): MenuEntry[] {
  const apps = DOCK_APPS.map((id): MenuEntry => {
    const app = getApp(id);
    const words = wordsForApp(id);
    return {
      name: app.title,
      tag: app.mnemonic,
      word: app.mnemonic,
      words: words.length > 0 ? words : [app.title.toLowerCase()],
      appId: id,
    };
  });
  const plain = (name: string, word: string, tag = ''): MenuEntry => ({
    name,
    tag,
    word,
    words: wordsFor(word),
  });
  return [
    ...apps,
    plain('Projects', 'projects', 'BOOK'),
    plain('Education', 'education'),
    plain('Skills', 'skills'),
    plain('About this site', 'about this site'),
    plain('Plain view', 'plain'),
    plain('Reset desk', 'reset'),
    ...THEMES.map((theme) => plain(`Theme: ${theme.label}`, THEME_WORDS[theme.id])),
    plain('Help', 'help'),
  ];
}

/** Keep the entries whose name, tag or one of whose words starts with the text. */
export function filterEntries(entries: readonly MenuEntry[], text: string): MenuEntry[] {
  const wanted = text.trim().toLowerCase().replace(/\s+/g, ' ');
  if (wanted === '') {
    return [...entries];
  }
  return entries.filter((entry) =>
    [entry.name.toLowerCase(), entry.tag.toLowerCase(), ...entry.words].some(
      (word) => word !== '' && word.startsWith(wanted),
    ),
  );
}

/** True when the text means something to the Menu. */
export function isKnown(text: string): boolean {
  const parsed = parseWords(text);
  return !(
    parsed.kind === 'unknown' ||
    parsed.kind === 'empty' ||
    (parsed.kind === 'entry' && parsed.entry.menu.type === 'none')
  );
}

/** Name of the DOM event that carries a command to the shell. */
export const COMMAND_EVENT = 'rsdesk:command';

export interface CommandEventDetail {
  input: string;
  /** Window id of the sender. */
  from?: string;
  /** Set by the shell before dispatchEvent returns. */
  reply?: string;
}

/**
 * Send a command line to the shell from anywhere. Gives the reply text,
 * or null when no shell is listening.
 */
export function sendShellCommand(input: string, from?: string): string | null {
  const detail: CommandEventDetail = from ? { input, from } : { input };
  window.dispatchEvent(new CustomEvent<CommandEventDetail>(COMMAND_EVENT, { detail }));
  return detail.reply ?? null;
}
