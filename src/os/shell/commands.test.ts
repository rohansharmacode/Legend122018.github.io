import { afterEach, describe, expect, it, vi } from 'vitest';
import { findByMnemonic, getApp, registry } from '../registry';
import type { AppId } from '../types';
import {
  COMMAND_EVENT,
  LISTING_APP,
  keyBarEntries,
  runCommand,
  sendShellCommand,
  type CommandEventDetail,
} from './commands';
import { watchlist } from '../shared/instruments';
import { emptyState, wmReducer, type WmState } from './wm';

const VIEWPORT = { width: 1200, height: 800 };

function desk(...ids: AppId[]): WmState {
  return ids.reduce(
    (state, appId) => wmReducer(state, { type: 'open', appId }),
    emptyState(VIEWPORT),
  );
}

const none = desk();
const chess = getApp('chess');
const contact = getApp('contact');
const listing = getApp(LISTING_APP);

describe('opening apps', () => {
  it('opens an app by its mnemonic, whatever the case', () => {
    expect(runCommand(chess.mnemonic.toLowerCase(), none)).toEqual({
      message: `Opened ${chess.title}.`,
      effect: { type: 'open', appId: 'chess' },
    });
  });

  it('treats the word GO at the end as optional', () => {
    const plain = runCommand(contact.mnemonic, none);
    expect(runCommand(`${contact.mnemonic} GO`, none)).toEqual(plain);
    expect(runCommand(`  ${contact.mnemonic.toLowerCase()}   go  `, none)).toEqual(plain);
  });

  it('knows every mnemonic in the registry', () => {
    for (const app of registry) {
      if (app.id === LISTING_APP) {
        continue;
      }
      expect(runCommand(app.mnemonic, none).effect).toEqual({ type: 'open', appId: app.id });
    }
  });

  it('opens a listing for a symbol', () => {
    expect(runCommand(`${listing.mnemonic} mmsim go`, none)).toEqual({
      message: `Opened ${listing.title}: MMSIM.`,
      effect: { type: 'open', appId: LISTING_APP, args: { sym: 'MMSIM' } },
    });
  });

  it('asks for a symbol when the listing mnemonic comes alone', () => {
    const result = runCommand(listing.mnemonic, none);
    expect(result.effect).toBeUndefined();
    expect(result.message).toBe(
      `${listing.mnemonic} needs a symbol. Example: ${listing.mnemonic} MMSIM GO.`,
    );
  });

  it('rejects a symbol that is not on the watchlist', () => {
    const result = runCommand(`${listing.mnemonic} XYZ`, none);
    expect(result.effect).toBeUndefined();
    expect(result.message).toContain('No instrument "XYZ".');
  });

  it('opens a listing for a bare symbol', () => {
    // Neither word is the mnemonic of an app.
    expect(findByMnemonic('MMSIM')).toBeUndefined();
    expect(findByMnemonic('FEMTO')).toBeUndefined();
    expect(runCommand('mmsim go', none)).toEqual({
      message: `Opened ${listing.title}: MMSIM.`,
      effect: { type: 'open', appId: LISTING_APP, args: { sym: 'MMSIM' } },
    });
    expect(runCommand('femto', none).effect).toEqual({
      type: 'open',
      appId: LISTING_APP,
      args: { sym: 'FEMTO' },
    });
  });

  it('lets an app keep a word that is also a symbol', () => {
    // CHESS is a symbol on the watchlist and the mnemonic of the chess app. The app wins.
    expect(findByMnemonic('CHESS')?.id).toBe('chess');
    expect(runCommand('CHESS GO', none)).toEqual({
      message: `Opened ${chess.title}.`,
      effect: { type: 'open', appId: 'chess' },
    });
    // The listing for that symbol is still one command away.
    expect(runCommand(`${listing.mnemonic} CHESS`, none).effect).toEqual({
      type: 'open',
      appId: LISTING_APP,
      args: { sym: 'CHESS' },
    });
  });

  it('sends every symbol on the watchlist one way: to its app if one owns the word, else to its listing', () => {
    const toApp: string[] = [];
    const toListing: string[] = [];
    for (const { sym } of watchlist) {
      const effect = runCommand(sym, none).effect;
      const owner = findByMnemonic(sym);
      if (owner) {
        expect(effect, sym).toEqual({ type: 'open', appId: owner.id });
        toApp.push(sym);
      } else {
        expect(effect, sym).toEqual({ type: 'open', appId: LISTING_APP, args: { sym } });
        toListing.push(sym);
      }
    }
    // Both ways are in use, so neither half of the rule passes by being empty.
    expect(toApp).toContain('CHESS');
    expect(toListing).toContain('MMSIM');
    expect(toApp.length + toListing.length).toBe(watchlist.length);
  });
});

describe('shell words', () => {
  it('opens the plain view and the shortcut list', () => {
    expect(runCommand('plain', none)).toEqual({
      message: 'Opening the plain view.',
      effect: { type: 'plain' },
    });
    expect(runCommand('HELP', none).effect).toEqual({ type: 'help' });
  });

  it('switches theme', () => {
    expect(runCommand('paper', none)).toEqual({
      message: 'Theme: paper.',
      effect: { type: 'theme', theme: 'paper' },
    });
    expect(runCommand('desk', none)).toEqual({
      message: 'Theme: desk.',
      effect: { type: 'theme', theme: 'desk' },
    });
  });

  it('answers unknown text in the words of the spec', () => {
    expect(runCommand('xyz', none)).toEqual({
      message: '"xyz" is not a listed symbol or command. Type help.',
    });
    expect(runCommand('GO', none).effect).toBeUndefined();
    expect(runCommand('   ', none)).toEqual({ message: '' });
  });
});

describe('window words', () => {
  const state = desk('contact', 'terminal', 'chess');

  it('says so when no window is open', () => {
    for (const word of ['next', 'prev', 'close', 'snap left']) {
      expect(runCommand(word, none)).toEqual({ message: 'No open windows.' });
    }
  });

  it('moves the focus forward and back', () => {
    expect(runCommand('next', state)).toEqual({
      message: `Focus: ${contact.title}.`,
      effect: { type: 'focus', id: 'contact' },
    });
    expect(runCommand('prev', state)).toEqual({
      message: `Focus: ${getApp('terminal').title}.`,
      effect: { type: 'focus', id: 'terminal' },
    });
  });

  it('closes and snaps the focused window', () => {
    expect(runCommand('close', state)).toEqual({
      message: `Closed ${chess.title}.`,
      effect: { type: 'close', id: 'chess' },
    });
    expect(runCommand('snap left', state)).toEqual({
      message: `Snapped ${chess.title} left.`,
      effect: { type: 'snap', id: 'chess', snap: 'left' },
    });
    expect(runCommand('snap right', state).effect).toMatchObject({ snap: 'right' });
    expect(runCommand('snap full', state).effect).toMatchObject({ snap: 'max' });
    expect(runCommand('snap restore', state).effect).toMatchObject({ snap: 'none' });
  });

  it('explains a bad side', () => {
    const message = 'snap takes left, right, full or restore.';
    expect(runCommand('snap up', state)).toEqual({ message });
    expect(runCommand('snap', state)).toEqual({ message });
  });

  it('tiles the open windows, however many there are', () => {
    expect(runCommand('tile', state)).toEqual({
      message: `Tiled ${state.windows.length} windows.`,
      effect: { type: 'tile' },
    });
    expect(runCommand('TILE GO', desk('chess'))).toEqual({
      message: 'Tiled 1 window.',
      effect: { type: 'tile' },
    });
    expect(runCommand('tile', desk())).toEqual({ message: 'No open windows.' });
  });

  it('acts on the window behind the sender, so a terminal can steer it', () => {
    expect(runCommand('close', state, 'chess').effect).toEqual({ type: 'close', id: 'terminal' });
    expect(runCommand('snap left', state, 'chess').effect).toMatchObject({ id: 'terminal' });
    // With nothing else open, the sender is the target.
    expect(runCommand('close', desk('chess'), 'chess').effect).toEqual({
      type: 'close',
      id: 'chess',
    });
  });
});

describe('key bar', () => {
  it('lists every app, then the plain view', () => {
    const entries = keyBarEntries();
    expect(entries.map((entry) => entry.word)).toEqual([
      ...registry.map((app) => app.mnemonic),
      'PLAIN',
    ]);
    expect(entries.at(-1)).toEqual({ word: 'PLAIN', name: 'Plain view' });
  });
});

describe('sendShellCommand', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('gives null when no shell is listening', () => {
    expect(sendShellCommand('next')).toBeNull();
  });

  it('carries the text to a listener and brings the reply back', () => {
    const seen: CommandEventDetail[] = [];
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<CommandEventDetail>).detail;
      seen.push({ ...detail });
      detail.reply = 'Focus: Tape.';
    };
    window.addEventListener(COMMAND_EVENT, listener);
    try {
      expect(sendShellCommand('next', 'terminal')).toBe('Focus: Tape.');
      expect(seen).toEqual([{ input: 'next', from: 'terminal' }]);
    } finally {
      window.removeEventListener(COMMAND_EVENT, listener);
    }
  });
});
