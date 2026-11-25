/*
 * Words on screen for the chess demo, in one place.
 * This file imports nothing, so the poster can use it without loading the game.
 */
export const TEXT = {
  demoLabel: 'Browser demo. A small JavaScript engine plays here. The real engine is Python and Numba.',
  evalLabel: 'Demo engine evaluation, in pawns.',
  whiteBetter: 'White is better',
  blackBetter: 'Black is better',
  level: 'Level',
  yourMove: 'Your move.',
  thinking: 'Engine thinking.',
  watching: 'Watching.',
  paused: 'Paused.',
  whiteWins: 'Checkmate. White wins.',
  blackWins: 'Checkmate. Black wins.',
  draw: 'Draw.',
  illegal: 'That move is not legal.',
  watchHint: 'The engine is playing both sides. Choose Play White or Play Black to move.',
  stopped: 'The demo engine stopped. Press New game to try again.',
  loadFailed: 'The browser demo failed to load. The facts below still stand.',
  run: 'Run browser demo',
} as const;
