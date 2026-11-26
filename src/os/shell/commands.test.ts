import { afterEach, describe, expect, it, vi } from 'vitest';
import { getApp, registry } from '../registry';
import type { AppId } from '../types';
import {
  COMMAND_EVENT,
  READER_APP,
  RESET_MESSAGE,
  filterEntries,
  isKnown,
  menuEntries,
  runCommand,
  sendShellCommand,
  type CommandEventDetail,
} from './commands';
import { DOCK_APPS } from './dockOrder';
import { EDUCATION_PATH, RECORD_PATH, SKILLS_PATH } from '../shared/deskTree';
import { watchlist } from '../shared/instruments';
import { PROJECTS_ARGS } from '../shared/words';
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

function opens(word: string): unknown {
  return runCommand(word, none).effect;
}

describe('opening apps', () => {
  it('opens an app by its tag, whatever the case', () => {
    expect(runCommand(chess.mnemonic.toLowerCase(), none)).toEqual({
      message: `Opened ${chess.title}.`,
      effect: { type: 'open', appId: 'chess' },
    });
  });

  it('takes "open WORD" and "WORD go" as the word itself', () => {
    const plain = runCommand(contact.mnemonic, none);
    expect(runCommand(`${contact.mnemonic} GO`, none)).toEqual(plain);
    expect(runCommand(`  ${contact.mnemonic.toLowerCase()}   go  `, none)).toEqual(plain);
    expect(runCommand('open contact', none)).toEqual(plain);
    expect(runCommand('OPEN Chess', none).effect).toEqual({ type: 'open', appId: 'chess' });
  });

  it('knows the name, tag and id of every app but the Reader', () => {
    for (const app of registry) {
      if (app.id === READER_APP) {
        continue;
      }
      for (const word of [app.title, app.mnemonic, app.id]) {
        expect(opens(word), word).toEqual({ type: 'open', appId: app.id });
      }
    }
  });

  it('follows table A5 of the spec', () => {
    const open = (appId: AppId) => ({ type: 'open', appId });
    for (const word of ['summary', 'home', 'ts', 'about', 'profile', 'ticket', 'now', 'current']) {
      expect(opens(word), word).toEqual(open('home'));
    }
    for (const word of ['projects', 'book']) {
      expect(opens(word), word).toEqual({ type: 'open', appId: 'home', args: PROJECTS_ARGS });
    }
    for (const word of ['competitions', 'results', 'tape']) {
      expect(opens(word), word).toEqual(open('results'));
    }
    for (const word of ['experience', 'seats', 'roles']) {
      expect(opens(word), word).toEqual(open('experience'));
    }
    for (const word of ['contact', 'email', 'mail', 'links']) {
      expect(opens(word), word).toEqual(open('contact'));
    }
    for (const word of ['market maker', 'Market  Maker', 'mm']) {
      expect(opens(word), word).toEqual(open('orderbook'));
    }
    for (const word of ['orbit', 'orb']) {
      expect(opens(word), word).toEqual(open('orbit'));
    }
    for (const word of ['console', 'terminal', 'cli']) {
      expect(opens(word), word).toEqual(open('terminal'));
    }
    for (const word of ['files', 'cab', 'ls']) {
      expect(opens(word), word).toEqual(open('files'));
    }
    for (const word of ['about this site', 'colophon']) {
      expect(opens(word), word).toEqual({
        type: 'open',
        appId: READER_APP,
        args: { path: 'about-this-site.txt' },
      });
    }
    expect(opens('copy')).toEqual({ type: 'copy' });
    for (const word of ['plain', 'print', 'cv']) {
      expect(opens(word), word).toEqual({ type: 'plain' });
    }
    for (const word of ['reset', 'tidy']) {
      expect(runCommand(word, none)).toEqual({ message: RESET_MESSAGE, effect: { type: 'reset' } });
    }
    for (const word of ['help', '?']) {
      expect(opens(word), word).toEqual({ type: 'help' });
    }
    expect(opens('clear')).toBeUndefined();
    expect(opens('flat')).toBeUndefined();
  });

  it('opens the Reader on a project code, and says so in plain words', () => {
    expect(runCommand('mmsim', none)).toEqual({
      message: `Opened ${watchlist.find((item) => item.sym === 'MMSIM')?.project.name}.`,
      effect: { type: 'open', appId: READER_APP, args: { sym: 'MMSIM' } },
    });
    expect(opens('quote FEMTO')).toEqual({ type: 'open', appId: READER_APP, args: { sym: 'FEMTO' } });
    expect(runCommand('quote XYZ', none).message).toBe(
      'No project with the code "XYZ". The Projects table in the Summary lists every code.',
    );
    expect(runCommand('quote', none).message).toBe('quote needs a project code. Example: quote MMSIM.');
  });

  it('lets an app name win over a project code', () => {
    expect(runCommand('CHESS', none)).toEqual({
      message: `Opened ${chess.title}.`,
      effect: { type: 'open', appId: 'chess' },
    });
    // The project page is still one command away.
    expect(opens('quote chess')).toEqual({ type: 'open', appId: READER_APP, args: { sym: 'CHESS' } });
  });

  it('opens the Reader on a file with read or cat', () => {
    expect(runCommand('read contact.txt', none)).toEqual({
      message: 'Opened contact.txt.',
      effect: { type: 'open', appId: READER_APP, args: { path: 'contact.txt' } },
    });
    expect(opens('cat contact.txt')).toEqual(opens('read contact.txt'));
    expect(runCommand('read', none).message).toBe('read needs a path. Example: read contact.txt.');
  });
});

describe('shell words', () => {
  it('opens the plain view and Help', () => {
    expect(runCommand('plain', none)).toEqual({
      message: 'Opening the plain view.',
      effect: { type: 'plain' },
    });
    expect(runCommand('HELP', none).effect).toEqual({ type: 'help' });
  });

  it('switches theme with the plain words, the old ones and "theme NAME"', () => {
    const cases: [string[], string, string][] = [
      [['light', 'paper', 'theme light', 'THEME Light'], 'Theme: Light.', 'paper'],
      [['dark', 'desk', 'theme dark'], 'Theme: Dark.', 'desk'],
      [['ledger', 'theme ledger'], 'Theme: Ledger.', 'ledger'],
      [['contrast', 'high contrast', 'theme high contrast', 'theme contrast'], 'Theme: High contrast.', 'contrast'],
    ];
    for (const [words, message, theme] of cases) {
      for (const word of words) {
        expect(runCommand(word, none), word).toEqual({ message, effect: { type: 'theme', theme } });
      }
    }
    expect(runCommand('theme', none)).toEqual({ message: 'Opened Theme.', effect: { type: 'themes' } });
    expect(runCommand('theme purple', none)).toEqual({
      message: 'No theme "purple". theme takes dark, light, ledger or contrast.',
    });
  });

  it('answers unknown text, with a suggestion when one word is close', () => {
    expect(runCommand('xyz', none)).toEqual({
      message: 'No command "xyz". Type help for the list.',
    });
    expect(runCommand('chss', none)).toEqual({
      message: 'No command "chss". Did you mean "chess"? Type help for the list.',
    });
    expect(runCommand('GO', none).effect).toBeUndefined();
    expect(runCommand('   ', none)).toEqual({ message: '' });
  });
});

describe('window words', () => {
  const state = desk('contact', 'terminal', 'chess');

  it('says so when no window is open', () => {
    for (const word of ['next', 'prev', 'close', 'float', 'snap left']) {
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

  it('closes the focused window, and moves it first or last with snap left and snap right', () => {
    expect(runCommand('close', state)).toEqual({
      message: `Closed ${chess.title}.`,
      effect: { type: 'close', id: 'chess' },
    });
    expect(runCommand('snap left', state)).toEqual({
      message: `Moved ${chess.title} to the first place.`,
      effect: { type: 'place', id: 'chess', place: 'first' },
    });
    expect(runCommand('snap right', state)).toEqual({
      message: `Moved ${chess.title} to the last place.`,
      effect: { type: 'place', id: 'chess', place: 'last' },
    });
    expect(runCommand('snap full', state).effect).toMatchObject({ place: 'max' });
    expect(runCommand('snap restore', state).effect).toMatchObject({ place: 'restore' });
  });

  it('floats the focused window, and says when it already floats', () => {
    expect(runCommand('float', state)).toEqual({
      message: `Floated ${chess.title}.`,
      effect: { type: 'float', id: 'chess' },
    });
    const floating = wmReducer(state, { type: 'float', id: 'chess' });
    expect(runCommand('float', floating)).toEqual({
      message: `${chess.title} already floats. Type tile to put it back.`,
    });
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

describe('Menu entries', () => {
  it('list the dock apps in dock order, then the sections inside windows, then desk actions', () => {
    const entries = menuEntries();
    expect(entries.map((entry) => entry.name)).toEqual([
      ...DOCK_APPS.map((id) => getApp(id).title),
      'Projects',
      'Education',
      'Skills',
      'About this site',
      'Plain view',
      'Reset desk',
      'Theme: Dark',
      'Theme: Light',
      'Theme: Ledger',
      'Theme: High contrast',
      'Help',
    ]);
    for (const entry of entries) {
      expect(isKnown(entry.word), entry.word).toBe(true);
    }
    // Only real window tags are shown. Plain view is not a window.
    expect(entries.find((entry) => entry.name === 'Plain view')?.tag).toBe('');
    expect(entries.find((entry) => entry.name === 'Projects')?.tag).toBe('BOOK');
  });

  it('show both meanings of "about", and a Projects entry for "projects"', () => {
    const entries = menuEntries();
    const names = (text: string) => filterEntries(entries, text).map((entry) => entry.name);
    expect(names('about')).toEqual(['Summary', 'About this site']);
    expect(names('projects')).toEqual(['Projects']);
    expect(names('grades')).toEqual(['Education']);
  });

  it('keep only the entries whose name, tag or alias starts with the text', () => {
    const entries = menuEntries();
    const names = (text: string) => filterEntries(entries, text).map((entry) => entry.name);
    expect(names('')).toHaveLength(entries.length);
    expect(names('exp')).toEqual(['Experience']);
    expect(names('TAPE')).toEqual(['Competitions']);
    expect(names('res')).toEqual(['Competitions', 'Plain view', 'Reset desk']);
    expect(names('zzz')).toEqual([]);
    // Section 7, item 7: typing "led" leaves "Theme: Ledger".
    expect(names('led')).toEqual(['Theme: Ledger']);
    expect(names('theme')).toEqual(['Theme: Dark', 'Theme: Light', 'Theme: Ledger', 'Theme: High contrast']);
  });

  it('opens education, skills, the record folder and Experience from plain words', () => {
    const state = none;
    expect(runCommand('education', state).effect).toEqual({
      type: 'open',
      appId: READER_APP,
      args: { path: EDUCATION_PATH },
    });
    expect(runCommand('grades', state).effect).toEqual({
      type: 'open',
      appId: READER_APP,
      args: { path: EDUCATION_PATH },
    });
    expect(runCommand('skills', state).effect).toEqual({
      type: 'open',
      appId: READER_APP,
      args: { path: SKILLS_PATH },
    });
    expect(runCommand('record', state).effect).toEqual({
      type: 'open',
      appId: 'files',
      args: { path: RECORD_PATH },
    });
    expect(runCommand('internship', state).effect).toEqual({ type: 'open', appId: 'experience' });
    expect(runCommand('resume', state).effect).toEqual({ type: 'plain' });
  });

  it('knows which typed words mean something', () => {
    expect(isKnown('results')).toBe(true);
    expect(isKnown('projects')).toBe(true);
    expect(isKnown('xyz')).toBe(false);
    expect(isKnown('clear')).toBe(false);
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
      detail.reply = 'Focus: Competitions.';
    };
    window.addEventListener(COMMAND_EVENT, listener);
    try {
      expect(sendShellCommand('next', 'terminal')).toBe('Focus: Competitions.');
      expect(seen).toEqual([{ input: 'next', from: 'terminal' }]);
    } finally {
      window.removeEventListener(COMMAND_EVENT, listener);
    }
  });
});
