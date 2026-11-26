/*
 * Pixel icons for the shell. The app icons come from the shared pixel art. The glyphs on
 * the window buttons are drawn here on an 8 pixel grid, in the colour of the button text.
 * Every icon is decoration: the control beside it carries the name.
 */
import { PixelIcon } from '../shared/PixelIcon';
import { PIXEL_ICONS, type PixelArt } from '../shared/pixelArt';
import type { AppId } from '../types';

/** The icon of an app. `size` is 16 in a title bar and 32 on the dock. */
export function AppIcon({ id, size = 16 }: { id: AppId; size?: number }) {
  return <PixelIcon art={PIXEL_ICONS[id]} size={size} className="os-icon" />;
}

const MOVE: PixelArt = [
  '...cc...',
  '..cccc..',
  '.c.cc.c.',
  'cccccccc',
  'cccccccc',
  '.c.cc.c.',
  '..cccc..',
  '...cc...',
];

/** Float window: a small frame lifted off a larger one. */
const FLOAT: PixelArt = [
  '...ccccc',
  '...ccccc',
  '...c...c',
  'ccccc..c',
  'c..cccc.',
  'c.....c.',
  'c.....c.',
  'ccccccc.',
];

/** Tile window: four tiles. */
const TILE: PixelArt = [
  'ccc..ccc',
  'ccc..ccc',
  'ccc..ccc',
  '........',
  '........',
  'ccc..ccc',
  'ccc..ccc',
  'ccc..ccc',
];

/** Move to first place: an arrow to the left edge. */
const FIRST: PixelArt = [
  'cc......',
  'cc..c...',
  'cc.cc...',
  'cccccccc',
  'cccccccc',
  'cc.cc...',
  'cc..c...',
  'cc......',
];

const MAXIMISE: PixelArt = [
  'cccccccc',
  'cccccccc',
  'c......c',
  'c......c',
  'c......c',
  'c......c',
  'c......c',
  'cccccccc',
];

const RESTORE: PixelArt = [
  '..cccccc',
  '..cccccc',
  '..c....c',
  'cccccc.c',
  'cccccc.c',
  'c....ccc',
  'c....c..',
  'cccccc..',
];

const CLOSE: PixelArt = [
  'cc....cc',
  'ccc..ccc',
  '.cccccc.',
  '..cccc..',
  '..cccc..',
  '.cccccc.',
  'ccc..ccc',
  'cc....cc',
];

const GRIP: PixelArt = [
  '........',
  '......cc',
  '......cc',
  '...cc.cc',
  '...cc.cc',
  'cc.cc.cc',
  'cc.cc.cc',
  '........',
];

/** Each glyph pixel is two CSS pixels wide. */
const GLYPH_SIZE = 16;

function Glyph({ art }: { art: PixelArt }) {
  return <PixelIcon art={art} size={GLYPH_SIZE} className="os-icon" />;
}

export function MoveIcon() {
  return <Glyph art={MOVE} />;
}

export function FloatIcon() {
  return <Glyph art={FLOAT} />;
}

export function TileIcon() {
  return <Glyph art={TILE} />;
}

export function FirstIcon() {
  return <Glyph art={FIRST} />;
}

export function MaximiseIcon({ restored }: { restored: boolean }) {
  return <Glyph art={restored ? MAXIMISE : RESTORE} />;
}

export function CloseIcon() {
  return <Glyph art={CLOSE} />;
}

export function GripIcon() {
  return <Glyph art={GRIP} />;
}
