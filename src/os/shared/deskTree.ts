/*
 * The virtual file tree behind Files and the Reader.
 * Folder and file names are ours. Every line of file text is built from src/content/site.ts.
 *
 *   desk:/
 *     book/     one .inst file per project
 *     tape/     one .txt file per competition
 *     seats/    one .txt file per role
 *     record/   long bio, education, awards, skills, interests, communities ("Bio, education and awards")
 *     current.txt  contact.txt  about-this-site.txt
 */
import {
  awards,
  communities,
  competitions,
  education,
  experience,
  identity,
  interests,
  projects,
  skills,
  type Competition,
  type ExperienceEntry,
  type Project,
} from '../../content/site';
import { getApp } from '../registry';
import { beforeComma, currentLines, linkById, profileLinks } from './copy';

export const ROOT_LABEL = 'desk:/';

export interface DeskFile {
  kind: 'file';
  /** File name, for example "mmsim.inst". */
  name: string;
  /** Path from the root, for example "book/mmsim.inst". Always lower case. */
  path: string;
  /** One short line that says what the file holds. */
  note: string;
  /** The file text, one string per line. */
  lines: string[];
  /** Set on .inst files: the id of the project in site.ts. */
  projectId?: string;
}

export interface DeskFolder {
  kind: 'folder';
  /** Folder name without a slash, for example "book". Also its path. */
  name: string;
  path: string;
  /** What the folder holds, with a count: "Projects, 15 files". */
  note: string;
  children: DeskFile[];
}

export type DeskNode = DeskFile | DeskFolder;

/** Instrument symbols. These are our names for the projects, not facts about them. */
const SYMBOLS: Record<string, string> = {
  orbit: 'ORBIT',
  'market-making-simulator': 'MMSIM',
  'chess-engine': 'CHESS',
  'battlecode-bot': 'BCODE',
  'tool-tip-detector': 'TIPS',
  'shift-plus': 'SHIFT',
  'model-portfolio': 'PORT',
  'melrose-research': 'MELR',
  'badminton-scoreboard': 'BADM',
  'lap-sim-dashboard': 'LAP',
  'fusion-recreation': 'F360',
  'gecko-shoe': 'GECKO',
  'energy-shoe': 'PIEZO',
  'femto-lift': 'FEMTO',
  cryobrace: 'CRYO',
};

/** Short file names for the competition files. The date prefix comes from site.ts. */
const TAPE_NAMES: Record<string, string> = {
  'phais-milkwars': 'milkwars',
  'openai-devday': 'devday',
};

/** Short file names for the role files. */
const SEAT_NAMES: Record<string, string> = {
  'queens-tower-exchange': 'qtx',
  'big-fish-tutors': 'big-fish',
  'private-tutor': 'private-tuition',
};

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export function symbolFor(projectId: string): string {
  return SYMBOLS[projectId] ?? projectId.toUpperCase();
}

/**
 * "2026-11" from "Nov 2026", "24 Oct 2026" or "Oct to Nov 2026".
 * A range gives its last month. An unreadable date gives an empty string.
 */
export function datePrefix(date: string): string {
  const year = /\b(\d{4})\b/.exec(date)?.[1];
  let month = 0;
  for (const word of date.toLowerCase().split(/[^a-z]+/)) {
    const index = MONTHS.indexOf(word.slice(0, 3));
    if (word.length >= 3 && index !== -1) {
      month = index + 1;
    }
  }
  if (!year || month === 0) {
    return '';
  }
  return `${year}-${String(month).padStart(2, '0')}`;
}

/** "Projects, 15 files". */
function folderNote(holds: string, count: number): string {
  return `${holds}, ${count} ${count === 1 ? 'file' : 'files'}`;
}

/** The root file that says how the site is built. Desktop icon "About this site" opens it. */
export const ABOUT_PATH = 'about-this-site.txt';
/** Schools, courses and grades. The Summary's Education button opens it. */
export const EDUCATION_PATH = 'record/education.txt';
/** The skills list. */
export const SKILLS_PATH = 'record/skills.txt';
/** The folder with the long bio, education, awards and skills. */
export const RECORD_PATH = 'record';

function file(folder: string, name: string, note: string, lines: string[]): DeskFile {
  return { kind: 'file', name, path: folder ? `${folder}/${name}` : name, note, lines };
}

function projectLines(project: Project): string[] {
  const lines = [`${symbolFor(project.id)}  ${project.name}`, '', project.summary];
  if (project.builtWith.length > 0) {
    lines.push(`Built with: ${project.builtWith.join(', ')}.`);
  }
  lines.push(`Status: ${project.result}`, project.link ?? 'No public link.');
  return lines;
}

function competitionLines(competition: Competition): string[] {
  return [
    competition.name,
    competition.date,
    `Result: ${competition.result}`,
    '',
    competition.summary,
  ];
}

/** A role with no confirmed dates gets no date line. */
function roleLines(role: ExperienceEntry): string[] {
  const lines = [role.role, role.organisation];
  if (role.dates) {
    lines.push(role.dates);
  }
  lines.push('', role.summary);
  return lines;
}

function contactLines(): string[] {
  const rows: Array<[string, string]> = [];
  const email = linkById('email');
  if (email) {
    rows.push([email.label, email.text]);
  }
  for (const link of profileLinks()) {
    rows.push([link.label, link.href]);
  }
  return rows.map(([label, value]) => `${label.padEnd(10)}${value}`);
}

/* Facts about this site, not about its owner. */
const ABOUT = [
  'RS Desk is a static site, built with Astro, React and TypeScript.',
  'GitHub Pages serves it. No tracking, no cookies, no requests to other hosts.',
  'The plain view holds the same content as real HTML and works with scripts off.',
  '',
  'Fonts, self-hosted, all under the SIL Open Font Licence 1.1:',
  '  Pixelify Sans, for the brand and headings in windows',
  '  Atkinson Hyperlegible Mono, for the interface, window titles and figures',
  '  Instrument Sans, for prose',
  '',
  'Libraries: Astro and React (MIT), chess.js (BSD 2-Clause).',
  `${getApp('orderbook').title} is a toy model, ${getApp('chess').title} is a browser demo and ${getApp('orbit').title} is a labelled sketch.`,
  'Each one says so.',
  '',
  'Two things on this desk are not in help.',
  `One is a word typed in the ${getApp('terminal').title}. The other needs a very large order in the ${getApp('orderbook').title}.`,
];

function buildTree(): DeskNode[] {
  const book: DeskFile[] = projects.map((project) => ({
    ...file('book', `${symbolFor(project.id).toLowerCase()}.inst`, project.name, projectLines(project)),
    projectId: project.id,
  }));

  const tape = competitions.map((competition) => {
    const prefix = datePrefix(competition.date);
    const short = TAPE_NAMES[competition.id] ?? competition.id;
    const name = `${prefix ? `${prefix}-` : ''}${short}.txt`;
    return file('tape', name, beforeComma(competition.name), competitionLines(competition));
  });

  const seats = experience.map((role) =>
    file(
      'seats',
      `${SEAT_NAMES[role.id] ?? role.id}.txt`,
      `${role.role}, ${beforeComma(role.organisation)}`,
      roleLines(role),
    ),
  );

  const record = [
    file('record', 'long-bio.txt', 'Long bio', identity.longBio.flatMap((p, i) => (i ? ['', p] : [p]))),
    file(
      'record',
      'education.txt',
      'Education',
      education.flatMap((entry, i) => [
        ...(i ? [''] : []),
        entry.school,
        entry.course,
        entry.dates,
        ...entry.details,
      ]),
    ),
    file('record', 'awards.txt', 'Earlier record', awards.map((award) => `${award.title}: ${award.detail}`)),
    file('record', 'skills.txt', 'Skills', skills.map((group) => `${group.area}: ${group.skills.join(', ')}.`)),
    file('record', 'interests.txt', 'Interests', [...interests]),
    file(
      'record',
      'communities.txt',
      'Communities',
      communities.map((item) => (item.role ? `${item.name} (${item.role})` : item.name)),
    ),
  ];

  const folder = (name: string, note: string, children: DeskFile[]): DeskFolder => ({
    kind: 'folder',
    name,
    path: name,
    note,
    children,
  });

  return [
    folder('book', folderNote('Projects', book.length), book),
    folder('tape', folderNote('Competitions', tape.length), tape),
    folder('seats', folderNote('Experience', seats.length), seats),
    folder('record', folderNote('Bio, education and awards', record.length), record),
    file('', 'current.txt', 'Work in progress', currentLines()),
    file('', 'contact.txt', 'Email and links', contactLines()),
    file('', ABOUT_PATH, 'How the site is built, fonts and licences', ABOUT),
  ];
}

/** The whole tree. Folders first, then the root files. */
export const deskTree: readonly DeskNode[] = buildTree();

/**
 * Tidy a path typed by a visitor or passed in a link.
 * "desk:/Book/MMSIM.inst", "/book/mmsim.inst" and "book/mmsim.inst/" all give "book/mmsim.inst".
 */
export function normalisePath(input: string): string {
  let path = input.trim().toLowerCase().replaceAll('\\', '/');
  if (path.startsWith(ROOT_LABEL)) {
    path = path.slice(ROOT_LABEL.length);
  }
  return path.replace(/^(\.?\/)+/, '').replace(/\/+$/, '');
}

/** Find a file or folder by its path. Unknown paths give undefined. */
export function findNode(input: string): DeskNode | undefined {
  const path = normalisePath(input);
  for (const node of deskTree) {
    if (node.path === path) {
      return node;
    }
    if (node.kind === 'folder') {
      const child = node.children.find((item) => item.path === path);
      if (child) {
        return child;
      }
    }
  }
  return undefined;
}

export interface Instrument {
  symbol: string;
  project: Project;
  file: DeskFile;
}

function instrumentOf(node: DeskFile): Instrument | undefined {
  const project = projects.find((item) => item.id === node.projectId);
  return project ? { symbol: symbolFor(project.id), project, file: node } : undefined;
}

/** Every instrument in the book, in site.ts order. */
export function instruments(): Instrument[] {
  const book = deskTree.find((node) => node.kind === 'folder' && node.name === 'book');
  if (!book || book.kind !== 'folder') {
    return [];
  }
  return book.children.flatMap((node) => instrumentOf(node) ?? []);
}

/** Find an instrument by symbol ("mmsim", "MMSIM") or by project id. */
export function findInstrument(key: string): Instrument | undefined {
  const wanted = key.trim().toLowerCase();
  if (!wanted) {
    return undefined;
  }
  return instruments().find(
    (item) => item.symbol.toLowerCase() === wanted || item.project.id === wanted,
  );
}

/** The instrument behind a .inst file, when the file is one. */
export function instrumentForFile(node: DeskFile): Instrument | undefined {
  return node.projectId ? instrumentOf(node) : undefined;
}
