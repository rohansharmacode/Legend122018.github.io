/*
 * The virtual file tree, built from the content model.
 * Root files, then four folders: book (projects), tape (competitions),
 * seats (experience) and record (about). Folders hold files only.
 * The file names are fixed by the design. The text inside comes from the content.
 */
import type { Competition, ExperienceEntry, Site } from '../../../content/site';
import { listInstruments, type Instrument } from './names';
import { currentLines, introLines, linkLines, out, type OutputLine } from './text';

export interface TreeFile {
  kind: 'file';
  name: string;
  /** Path from the root, for example "book/mmsim.inst". */
  path: string;
  /** Short description shown beside a root file. */
  note?: string;
  lines: OutputLine[];
}

export interface TreeFolder {
  kind: 'folder';
  name: string;
  path: string;
  /** Count shown beside the folder, for example "15 instruments". */
  note: string;
  /** How many names to print on one row of the tree. */
  perRow: number;
  files: TreeFile[];
}

export type TreeEntry = TreeFile | TreeFolder;

export const ROOT_LABEL = 'desk:/';

/** File name, then the id of the competition in the content model. */
const TAPE_FILES: readonly (readonly [string, string])[] = [
  ['2026-11-milkwars.txt', 'phais-milkwars'],
  ['2026-11-battlecode.txt', 'battlecode'],
  ['2026-11-devday.txt', 'openai-devday'],
  ['2026-10-xrlabs.txt', 'xrlabs'],
  ['2026-10-accel.txt', 'accel'],
  ['2026-10-robomasters.txt', 'robomasters'],
  ['2026-09-chessathon.txt', 'chessathon'],
];

/** File name, then the id of the experience entry in the content model. */
const SEAT_FILES: readonly (readonly [string, string])[] = [
  ['qtx.txt', 'queens-tower-exchange'],
  ['hrt-visit.txt', 'hrt-visit'],
  ['ascendia.txt', 'ascendia'],
  ['big-fish.txt', 'big-fish-tutors'],
  ['private-tuition.txt', 'private-tutor'],
  ['bae-systems.txt', 'bae-systems'],
  ['mbda.txt', 'mbda'],
];

const COLOPHON: readonly string[] = [
  'RS Desk',
  'A static site, built by hand with Astro, React and TypeScript.',
  'No tracking, no cookies, no backend.',
  '',
  'Fonts, self-hosted, each under the SIL Open Font Licence 1.1:',
  '  Doto                        display figures',
  '  Atkinson Hyperlegible Mono  interface and tables',
  '  Instrument Sans             prose',
  '',
  'The apps that run a demo are browser demos or toy models. Each one says so.',
  'Two things on this desk are not in help.',
];

function file(folder: string, name: string, lines: OutputLine[], note?: string): TreeFile {
  const path = folder ? `${folder}/${name}` : name;
  return note ? { kind: 'file', name, path, note, lines } : { kind: 'file', name, path, lines };
}

function field(label: string, value: string): OutputLine {
  return out(`${label.padEnd(12)}${value}`);
}

function instrumentLines(item: Instrument): OutputLine[] {
  const { project } = item;
  const lines = [out(`${item.sym}  ${project.name}`), field('What it is', project.summary)];
  if (project.builtWith.length > 0) {
    lines.push(field('Built with', project.builtWith.join(', ')));
  }
  lines.push(field('Status', project.result));
  if (project.link) {
    const line = field('Link', project.link);
    lines.push({ ...line, link: { text: project.link, href: project.link } });
  } else {
    lines.push(field('Link', 'No public link.'));
  }
  return lines;
}

function competitionLines(item: Competition): OutputLine[] {
  return [out(item.name), field('Date', item.date), field('Result', item.result), out(item.summary)];
}

function seatLines(item: ExperienceEntry): OutputLine[] {
  const lines = [out(item.role), out(item.organisation)];
  // Unconfirmed dates are left out of the content, so they are left out here too.
  if (item.dates) {
    lines.push(out(item.dates));
  }
  lines.push(out(item.summary));
  return lines;
}

function tearSheetLines(content: Site): OutputLine[] {
  return [
    ...introLines(content),
    out(''),
    out(content.identity.shortBio),
    out(''),
    ...content.headlineResults.map((item) => out(item.sentence)),
  ];
}

function educationLines(content: Site): OutputLine[] {
  const lines: OutputLine[] = [];
  content.education.forEach((item, index) => {
    if (index > 0) {
      lines.push(out(''));
    }
    lines.push(out(item.school), out(item.course), out(item.dates), ...item.details.map(out));
  });
  return lines;
}

function longBioLines(content: Site): OutputLine[] {
  const lines: OutputLine[] = [];
  content.identity.longBio.forEach((paragraph, index) => {
    if (index > 0) {
      lines.push(out(''));
    }
    lines.push(out(paragraph));
  });
  return lines;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Build the whole tree. Entries whose content is missing are left out. */
export function buildTree(content: Site): TreeEntry[] {
  const book = listInstruments(content).map((item) =>
    file('book', `${item.sym.toLowerCase()}.inst`, instrumentLines(item)),
  );

  const tape: TreeFile[] = [];
  for (const [name, id] of TAPE_FILES) {
    const item = content.competitions.find((entry) => entry.id === id);
    if (item) {
      tape.push(file('tape', name, competitionLines(item)));
    }
  }

  const seats: TreeFile[] = [];
  for (const [name, id] of SEAT_FILES) {
    const item = content.experience.find((entry) => entry.id === id);
    if (item) {
      seats.push(file('seats', name, seatLines(item)));
    }
  }

  const record = [
    file('record', 'long-bio.txt', longBioLines(content)),
    file('record', 'education.txt', educationLines(content)),
    file(
      'record',
      'awards.txt',
      content.awards.map((item) => out(`${item.title}: ${item.detail}`)),
    ),
    file(
      'record',
      'skills.txt',
      content.skills.map((group) => out(`${group.area}: ${group.skills.join(', ')}`)),
    ),
    file('record', 'interests.txt', content.interests.map(out)),
    file(
      'record',
      'communities.txt',
      content.communities.map((item) => out(item.role ? `${item.name} (${item.role})` : item.name)),
    ),
  ];

  return [
    file('', 'tearsheet.txt', tearSheetLines(content), 'name, headline, short bio, four lead results'),
    file('', 'current.txt', currentLines(content), 'work in progress'),
    file('', 'wire.txt', linkLines(content), 'email and links'),
    file('', 'colophon.txt', COLOPHON.map(out), 'how the site is built, fonts and licences'),
    {
      kind: 'folder',
      name: 'book',
      path: 'book',
      note: plural(book.length, 'instrument', 'instruments'),
      perRow: 5,
      files: book,
    },
    {
      kind: 'folder',
      name: 'tape',
      path: 'tape',
      note: plural(tape.length, 'result', 'results'),
      perRow: 3,
      files: tape,
    },
    {
      kind: 'folder',
      name: 'seats',
      path: 'seats',
      note: plural(seats.length, 'role', 'roles'),
      perRow: 4,
      files: seats,
    },
    {
      kind: 'folder',
      name: 'record',
      path: 'record',
      note: plural(record.length, 'file', 'files'),
      perRow: 4,
      files: record,
    },
  ];
}

/**
 * Tidy a typed path: "desk:/Book/MMSIM.inst", "./book/mmsim.inst" and "/book/mmsim.inst/"
 * all give "book/mmsim.inst". The root gives an empty string.
 */
export function normalisePath(path: string): string {
  return path
    .trim()
    .toLowerCase()
    .replace(/\\/g, '/')
    .replace(/^desk:/, '')
    .split('/')
    .filter((part) => part !== '' && part !== '.')
    .join('/');
}

export type Lookup =
  | { kind: 'file'; file: TreeFile }
  | { kind: 'folder' }
  | { kind: 'missing' };

export function lookUp(tree: readonly TreeEntry[], path: string): Lookup {
  const wanted = normalisePath(path);
  if (wanted === '') {
    return { kind: 'folder' };
  }
  for (const entry of tree) {
    if (entry.path === wanted) {
      return entry.kind === 'file' ? { kind: 'file', file: entry } : { kind: 'folder' };
    }
    if (entry.kind === 'folder') {
      const inside = entry.files.find((item) => item.path === wanted);
      if (inside) {
        return { kind: 'file', file: inside };
      }
    }
  }
  return { kind: 'missing' };
}

/** Every file path, in tree order. Used for Tab completion. */
export function filePaths(tree: readonly TreeEntry[]): string[] {
  return tree.flatMap((entry) =>
    entry.kind === 'file' ? [entry.path] : entry.files.map((item) => item.path),
  );
}

const NOTE_COLUMN = 21;

/** The tree as text: one row per root entry, then the names inside each folder in columns. */
export function treeLines(tree: readonly TreeEntry[]): string[] {
  const lines = [ROOT_LABEL];
  for (const entry of tree) {
    const label = entry.kind === 'folder' ? `${entry.name}/` : entry.name;
    lines.push(entry.note ? `  ${label.padEnd(NOTE_COLUMN)}${entry.note}` : `  ${label}`);
    if (entry.kind === 'folder') {
      const names = entry.files.map((item) => item.name);
      const width = Math.max(0, ...names.map((name) => name.length)) + 2;
      for (let start = 0; start < names.length; start += entry.perRow) {
        const row = names.slice(start, start + entry.perRow);
        lines.push(`    ${row.map((name) => name.padEnd(width)).join('').trimEnd()}`);
      }
    }
  }
  return lines;
}
