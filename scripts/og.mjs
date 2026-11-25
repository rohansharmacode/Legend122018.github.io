/*
 * Builds public/og.png, the Open Graph image (1200 by 630 pixels).
 *
 *   node scripts/og.mjs
 *
 * It is not part of the site build. Run it by hand when the name, the headline or the four
 * lead results change, then commit the new public/og.png.
 *
 * How it works:
 *   - The name, the headline, the figures, the event names and the domain come from
 *     src/content/site.ts. Node 22.18 or later reads that file directly.
 *   - One label is typed here: the desk name in DESK_NAME. The design spec fixes it and the
 *     content model does not hold it.
 *   - Colours come from the desk theme in src/styles/tokens.css.
 *   - The picture is one SVG string. sharp turns it into a PNG in memory. The script checks the
 *     size and the byte count, and only then writes public/og.png.
 *   - The four figures are drawn as dots on a 5 by 7 grid, so they need no font at all.
 *   - Other text asks for common system fonts first and ends with the generic families
 *     "sans-serif" and "monospace". The site fonts are not installed on a build machine, so the
 *     script does not ask for them. The letter shapes of that text depend on the machine that
 *     runs this script. Look at the picture before you commit it.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { headlineResults, identity, links, tickerItems } from '../src/content/site.ts';

const WIDTH = 1200;
const HEIGHT = 630;
const MAX_BYTES = 200 * 1024;
/** The desk name of the design spec. The status bar of the desk view shows the same words. */
const DESK_NAME = 'RS DESK';

const OUT = fileURLToPath(new URL('../public/og.png', import.meta.url));
const TOKENS = fileURLToPath(new URL('../src/styles/tokens.css', import.meta.url));

/** Read the desk theme colours from tokens.css, so no colour is typed twice. */
async function deskColours() {
  const css = await readFile(TOKENS, 'utf8');
  const block = /\[data-theme="desk"\]\s*\{([^}]*)\}/.exec(css);
  if (!block) {
    throw new Error('tokens.css has no desk theme block.');
  }
  const colours = {};
  for (const [, name, hex] of block[1].matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})\b/g)) {
    colours[name] = hex;
  }
  for (const name of ['bg', 'border', 'text', 'muted', 'accent']) {
    if (!colours[name]) {
      throw new Error(`tokens.css has no desk colour named --${name}.`);
    }
  }
  return colours;
}

/*
 * Dot patterns for the figures, drawn for this site. Seven rows of five, "#" is a dot.
 * Only the characters the board figures can use are here.
 */
const GLYPHS = {
  0: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  1: ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  3: ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  7: ['#####', '....#', '...#.', '..#..', '..#..', '..#..', '..#..'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  9: ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  '/': ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'],
  '~': ['.....', '.....', '.#...', '#.#.#', '...#.', '.....', '.....'],
};

/** Grid step and dot radius. Seven rows at 6px give the cap height of a 64px display face. */
const PITCH = 6;
const DOT = 2.6;

function escapeXml(text) {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

/** Circles for one figure. (x, y) is the top left corner of the first character. */
function dotText(text, x, y, fill) {
  const dots = [];
  [...text].forEach((char, index) => {
    const glyph = GLYPHS[char];
    if (!glyph) {
      throw new Error(`No dot pattern for "${char}" in "${text}". Add one to GLYPHS.`);
    }
    const left = x + index * PITCH * 6;
    glyph.forEach((row, rowIndex) => {
      [...row].forEach((cell, column) => {
        if (cell === '#') {
          const cx = left + column * PITCH + PITCH / 2;
          const cy = y + rowIndex * PITCH + PITCH / 2;
          dots.push(`<circle cx="${cx}" cy="${cy}" r="${DOT}"/>`);
        }
      });
    });
  });
  return `<g fill="${fill}">${dots.join('')}</g>`;
}

/** Break text into lines of at most `max` characters, at spaces. */
function wrap(text, max) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    if (line && `${line} ${word}`.length > max) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) {
    lines.push(line);
  }
  return lines;
}

/** The four lead results: the board figure and the event name for each. */
function leadCells() {
  return headlineResults.map((result) => {
    const item = tickerItems.find((candidate) => candidate.detail === result.sentence);
    if (!item) {
      throw new Error(`No ticker item matches the lead result "${result.id}".`);
    }
    return { figure: item.value, event: result.event };
  });
}

function buildSvg(colours) {
  const sans = 'font-family="Segoe UI, Helvetica Neue, Helvetica, Arial, DejaVu Sans, sans-serif"';
  const mono = 'font-family="Consolas, Menlo, DejaVu Sans Mono, Courier New, monospace"';
  const domain = links.find((link) => link.id === 'website')?.text ?? '';

  const headline = wrap(identity.headline, 62);
  if (headline.length > 2) {
    throw new Error('The headline needs more than two lines. Shorten it or widen the wrap.');
  }

  // A strip of four joined cells, 60px in from each side.
  const cells = leadCells();
  const stripLeft = 60;
  const stripTop = 346;
  const cellWidth = (WIDTH - stripLeft * 2) / cells.length;
  const cellHeight = 160;
  const pad = 12;

  const cellParts = cells.map((cell, index) => {
    const left = stripLeft + index * cellWidth;
    const figureWidth = cell.figure.length * PITCH * 6 - PITCH;
    if (figureWidth > cellWidth - pad * 2) {
      throw new Error(`The figure "${cell.figure}" is too wide for its cell.`);
    }
    const eventLines = wrap(cell.event, 20);
    if (eventLines.length > 2) {
      throw new Error(`The event name "${cell.event}" needs more than two lines.`);
    }
    const divider =
      index === 0
        ? ''
        : `<line x1="${left + 0.5}" y1="${stripTop}" x2="${left + 0.5}" y2="${stripTop + cellHeight}" stroke="${colours.border}"/>`;
    const names = eventLines
      .map(
        (line, lineIndex) =>
          `<text x="${left + pad}" y="${stripTop + 100 + lineIndex * 26}" ${mono} font-size="20" fill="${colours.muted}">${escapeXml(line)}</text>`,
      )
      .join('');
    return divider + dotText(cell.figure, left + pad, stripTop + 24, colours.accent) + names;
  });

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">`,
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="${colours.bg}"/>`,
    `<rect x="24.5" y="24.5" width="${WIDTH - 49}" height="${HEIGHT - 49}" fill="none" stroke="${colours.border}"/>`,
    `<text x="60" y="78" ${mono} font-size="22" letter-spacing="2" fill="${colours.muted}">${escapeXml(DESK_NAME)}</text>`,
    `<text x="60" y="196" ${sans} font-size="76" font-weight="600" fill="${colours.text}">${escapeXml(identity.name.toUpperCase())}</text>`,
    ...headline.map(
      (line, index) =>
        `<text x="60" y="${250 + index * 40}" ${sans} font-size="30" fill="${colours.muted}">${escapeXml(line)}</text>`,
    ),
    `<rect x="${stripLeft + 0.5}" y="${stripTop + 0.5}" width="${WIDTH - stripLeft * 2 - 1}" height="${cellHeight - 1}" fill="none" stroke="${colours.border}"/>`,
    ...cellParts,
    `<text x="${WIDTH - 60}" y="566" ${mono} font-size="20" text-anchor="end" fill="${colours.muted}">${escapeXml(domain)}</text>`,
    '</svg>',
  ].join('\n');
}

const svg = buildSvg(await deskColours());

const png = await sharp(Buffer.from(svg))
  .png({ compressionLevel: 9, palette: true, colours: 128, dither: 0 })
  .toBuffer();

// Check the bytes before they replace the committed file. A failed check leaves it as it was.
const info = await sharp(png).metadata();
if (info.format !== 'png' || info.width !== WIDTH || info.height !== HEIGHT) {
  throw new Error(
    `Made ${info.format} ${info.width}x${info.height}. Expected png ${WIDTH}x${HEIGHT}. public/og.png is unchanged.`,
  );
}
if (png.length > MAX_BYTES) {
  throw new Error(
    `The image is ${png.length} bytes. The limit is ${MAX_BYTES}. public/og.png is unchanged.`,
  );
}

await writeFile(OUT, png);
console.log(`Wrote public/og.png: ${info.width}x${info.height} PNG, ${png.length} bytes.`);
