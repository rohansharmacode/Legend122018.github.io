/*
 * The keyboard map. keyAction is pure: it reads a key event and says what the shell should do.
 * Letters are matched by physical key (event.code), because Option on a Mac changes event.key.
 * Alt+P (toggle plain view) is handled in boot.ts, so it also works from the plain view.
 *
 * The chords work everywhere on the desk, text fields included. On a Mac, Option and one
 * of these keys therefore does not type its special character while the desk is open.
 * AltGr (Ctrl and Alt together) is never a chord, so it still types.
 * "?" opens Help. The shell ignores it while focus is in a text field, so it still types there.
 */
import { STEP, type Snap } from './wm';

export type Mode = 'move' | 'resize';

export type KeyAction =
  | { type: 'launcher' }
  | { type: 'help' }
  | { type: 'cycle'; dir: 1 | -1 }
  | { type: 'close' }
  | { type: 'mode'; mode: Mode }
  | { type: 'nudge'; dx: number; dy: number }
  | { type: 'snap'; snap: Snap }
  | { type: 'drop' }
  | { type: 'cancel' }
  /** Tab was pressed in a mode. The mode ends and Tab does its normal work. */
  | { type: 'leave' };

export interface KeyInput {
  key: string;
  code: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}

const ARROWS: Record<string, { dx: number; dy: number; snap: Snap }> = {
  ArrowLeft: { dx: -STEP, dy: 0, snap: 'left' },
  ArrowRight: { dx: STEP, dy: 0, snap: 'right' },
  ArrowUp: { dx: 0, dy: -STEP, snap: 'max' },
  ArrowDown: { dx: 0, dy: STEP, snap: 'none' },
};

export function keyAction(event: KeyInput, mode: Mode | null): KeyAction | null {
  const { altKey, ctrlKey, metaKey } = event;

  if ((ctrlKey || metaKey) && !altKey && event.key.toLowerCase() === 'k') {
    return { type: 'launcher' };
  }

  if (altKey && !ctrlKey && !metaKey) {
    switch (event.code) {
      case 'Period':
        return { type: 'cycle', dir: 1 };
      case 'Comma':
        return { type: 'cycle', dir: -1 };
      case 'KeyW':
        return { type: 'close' };
      case 'KeyM':
        return { type: 'mode', mode: 'move' };
      case 'KeyR':
        return { type: 'mode', mode: 'resize' };
      default:
        return null;
    }
  }

  if (altKey || ctrlKey || metaKey) {
    return null;
  }

  if (!mode) {
    return event.key === '?' ? { type: 'help' } : null;
  }

  const arrow = ARROWS[event.key];
  if (arrow) {
    if (event.shiftKey) {
      // Shift and an arrow snaps, in move mode only.
      return mode === 'move' ? { type: 'snap', snap: arrow.snap } : null;
    }
    return { type: 'nudge', dx: arrow.dx, dy: arrow.dy };
  }
  switch (event.key) {
    case 'Enter':
      return { type: 'drop' };
    case 'Escape':
      return { type: 'cancel' };
    case 'Tab':
      return { type: 'leave' };
    default:
      return null;
  }
}

export const MOVE_HINT = 'Moving. Arrows move, Shift and an arrow snaps, Enter drops, Esc cancels.';
export const RESIZE_HINT = 'Resizing. Arrows resize, Enter keeps, Esc cancels.';

export interface Shortcut {
  action: string;
  /** Alternatives. Each one is a chord: keys held together. */
  chords: string[][];
  note?: string;
  /** Names of the buttons on the desk that do the same. Empty when no button does. */
  buttons: readonly string[];
  /** Another way that needs no chord. Every row without a button has one. */
  also?: string;
}

/** The keyboard table in the Help dialog. */
export const SHORTCUTS: readonly Shortcut[] = [
  {
    action: 'Open the Menu',
    chords: [
      ['Ctrl', 'K'],
      ['Cmd', 'K'],
    ],
    note: 'Esc closes it and goes back.',
    buttons: ['Menu'],
  },
  {
    action: 'Open Help',
    chords: [['?']],
    note: 'Not while typing in a field.',
    buttons: ['Help'],
  },
  {
    action: 'Next window',
    chords: [['Alt', '.']],
    buttons: [],
    also: 'No button. The dock focuses any app. Or type NEXT.',
  },
  {
    action: 'Previous window',
    chords: [['Alt', ',']],
    buttons: [],
    also: 'No button. The dock focuses any app. Or type PREV.',
  },
  { action: 'Close window', chords: [['Alt', 'W']], buttons: ['Close'] },
  {
    action: 'Move window',
    chords: [['Alt', 'M']],
    note: 'Then arrows move by 16 pixels. Enter drops, Esc cancels.',
    buttons: ['Move window'],
  },
  {
    action: 'Snap window',
    chords: [
      ['Shift', 'Left'],
      ['Shift', 'Right'],
      ['Shift', 'Up'],
      ['Shift', 'Down'],
    ],
    note: 'In move mode. Left half, right half, maximise, restore.',
    buttons: ['Snap left', 'Snap right', 'Maximise'],
    also: 'The same button again restores.',
  },
  {
    action: 'Resize window',
    chords: [['Alt', 'R']],
    note: 'Then arrows resize by 16 pixels. Enter keeps, Esc cancels.',
    buttons: ['Resize window'],
  },
  { action: 'Toggle plain view', chords: [['Alt', 'P']], buttons: ['Plain view'] },
];
