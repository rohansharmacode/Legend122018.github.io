/*
 * The command line. runCommand turns typed text into one effect and one line of reply.
 * It is pure: Shell.tsx carries out the effect.
 *
 * Any app can send the same text to the shell with sendShellCommand, for example the
 * terminal for "next", "close", "snap left", "tile" or "paper". The reply comes back as a string.
 */
import { findByMnemonic, getApp, registry } from '../registry';
import type { AppArgs, AppId } from '../types';
import { findInstrument } from '../shared/instruments';
import { topWindow, type Snap, type WmState } from './wm';

export type Theme = 'desk' | 'paper';

export type Effect =
  | { type: 'open'; appId: AppId; args?: AppArgs }
  | { type: 'focus'; id: string }
  | { type: 'close'; id: string }
  | { type: 'snap'; id: string; snap: Snap }
  | { type: 'tile' }
  | { type: 'theme'; theme: Theme }
  | { type: 'plain' }
  | { type: 'help' };

export interface CommandResult {
  message: string;
  effect?: Effect;
}

/** The app that shows one instrument. Its mnemonic takes a symbol. */
export const LISTING_APP: AppId = 'viewer';
/** The word that opens the plain view. It is not an app. */
export const PLAIN_WORD = 'PLAIN';

const SNAP_WORDS: Record<string, Snap> = {
  LEFT: 'left',
  RIGHT: 'right',
  FULL: 'max',
  RESTORE: 'none',
};

export function listingNeedsSymbol(): string {
  const { mnemonic } = getApp(LISTING_APP);
  return `${mnemonic} needs a symbol. Example: ${mnemonic} MMSIM GO.`;
}

/**
 * Run one line of text against the current windows.
 * `from` is the window that sent the command, if any. Window commands then act on the
 * top window that is not the sender, so a terminal can steer the window behind it.
 */
export function runCommand(input: string, state: WmState, from?: string): CommandResult {
  const typed = input.trim();
  const words = typed.toUpperCase().split(/\s+/).filter(Boolean);
  // The word GO at the end is optional.
  if (words.length > 1 && words[words.length - 1] === 'GO') {
    words.pop();
  }
  const [first = '', second] = words;
  if (first === '') {
    return { message: '' };
  }

  const app = findByMnemonic(first);
  if (app && app.id === LISTING_APP) {
    if (!second) {
      return { message: listingNeedsSymbol() };
    }
    return openListing(second);
  }
  if (app) {
    return { message: `Opened ${app.title}.`, effect: { type: 'open', appId: app.id } };
  }

  const others = state.windows.filter((win) => win.id !== from);
  const target =
    others.reduce<(typeof others)[number] | undefined>(
      (top, win) => (!top || win.z > top.z ? win : top),
      undefined,
    ) ?? topWindow(state);
  const targetName = target ? getApp(target.appId).title : '';

  switch (first) {
    case PLAIN_WORD:
      return { message: 'Opening the plain view.', effect: { type: 'plain' } };
    case 'HELP':
      return { message: 'Opened the shortcut list.', effect: { type: 'help' } };
    case 'DESK':
    case 'PAPER': {
      const theme = first === 'DESK' ? 'desk' : 'paper';
      return { message: `Theme: ${theme}.`, effect: { type: 'theme', theme } };
    }
    case 'NEXT':
    case 'PREV': {
      const count = state.windows.length;
      const top = topWindow(state);
      if (!top) {
        return { message: 'No open windows.' };
      }
      const step = first === 'NEXT' ? 1 : -1;
      const next = state.windows[(state.windows.indexOf(top) + step + count) % count] ?? top;
      return {
        message: `Focus: ${getApp(next.appId).title}.`,
        effect: { type: 'focus', id: next.id },
      };
    }
    case 'CLOSE':
      if (!target) {
        return { message: 'No open windows.' };
      }
      return { message: `Closed ${targetName}.`, effect: { type: 'close', id: target.id } };
    case 'TILE': {
      const count = state.windows.length;
      if (count === 0) {
        return { message: 'No open windows.' };
      }
      return {
        message: `Tiled ${count} ${count === 1 ? 'window' : 'windows'}.`,
        effect: { type: 'tile' },
      };
    }
    case 'SNAP': {
      const snap = second ? SNAP_WORDS[second] : undefined;
      if (!snap) {
        return { message: 'snap takes left, right, full or restore.' };
      }
      if (!target) {
        return { message: 'No open windows.' };
      }
      const said: Record<Snap, string> = {
        left: `Snapped ${targetName} left.`,
        right: `Snapped ${targetName} right.`,
        max: `Maximised ${targetName}.`,
        none: `Restored ${targetName}.`,
      };
      return { message: said[snap], effect: { type: 'snap', id: target.id, snap } };
    }
    default:
      break;
  }

  // A bare symbol opens its listing. App mnemonics were checked first, so they win.
  if (words.length === 1 && findInstrument(first)) {
    return openListing(first);
  }
  return { message: `"${typed}" is not a listed symbol or command. Type help.` };
}

function openListing(symbol: string): CommandResult {
  const instrument = findInstrument(symbol);
  if (!instrument) {
    return { message: `No instrument "${symbol}". The Book in the Tear Sheet has the symbols.` };
  }
  return {
    message: `Opened ${getApp(LISTING_APP).title}: ${instrument.sym}.`,
    effect: { type: 'open', appId: LISTING_APP, args: { sym: instrument.sym } },
  };
}

/** One entry of the launcher list: a mnemonic and the name it opens. */
export interface KeyBarEntry {
  word: string;
  name: string;
  appId?: AppId;
}

/** Every mnemonic, in registry order, then the plain view. */
export function keyBarEntries(): KeyBarEntry[] {
  return [
    ...registry.map((app) => ({ word: app.mnemonic, name: app.title, appId: app.id })),
    { word: PLAIN_WORD, name: 'Plain view' },
  ];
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
