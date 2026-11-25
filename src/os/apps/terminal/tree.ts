/*
 * The virtual file tree of the Console.
 * Root files, then four folders: book (projects), tape (competitions),
 * seats (experience) and record (bio, education and awards). Folders hold files only.
 *
 * One source: every file but the project files is read from shared/deskTree.ts, the tree
 * behind Files and the Reader, so "read contact.txt" prints what the Reader shows. A web
 * address in a line becomes a real link. The project files keep the Console's own field
 * layout, because the Reader shows a project as a page with tabs, not as text.
 */
import type { Site } from '../../../content/site';
import { lowerFirst } from '../../shared/copy';
import { deskTree, type DeskFile } from '../../shared/deskTree';
import { listInstruments, type Instrument } from './names';
import { out, type OutputLine } from './text';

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
  /** What the folder holds, with a count: "Projects, 15 files". */
  note: string;
  /** How many names to print on one row of the tree. */
  perRow: number;
  files: TreeFile[];
}

export type TreeEntry = TreeFile | TreeFolder;

export const ROOT_LABEL = 'desk:/';

/** How many names one row of the tree holds, by folder. */
const PER_ROW: Readonly<Record<string, number>> = { book: 5, tape: 3, seats: 4, record: 4 };

const WEB_ADDRESS = /https?:\/\/\S+/;

/** One line of file text. A web address in it becomes a real link. */
export function textLine(text: string): OutputLine {
  const found = WEB_ADDRESS.exec(text);
  return found ? { text, link: { text: found[0], href: found[0] } } : out(text);
}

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

/** A file of the shared tree, as Console lines. */
function fromDesk(node: DeskFile, folder: string, note?: string): TreeFile {
  return file(folder, node.name, node.lines.map(textLine), note);
}

/** "Projects, 15 files". The same notes as in Files. */
function folderNote(holds: string, count: number): string {
  return `${holds}, ${count} ${count === 1 ? 'file' : 'files'}`;
}

/**
 * Build the whole tree. The project files follow `content`. Every other file is the
 * shared desk tree's own text.
 */
export function buildTree(content: Site): TreeEntry[] {
  const roots: TreeEntry[] = [];
  const folders: TreeEntry[] = [];
  for (const node of deskTree) {
    if (node.kind === 'file') {
      roots.push(fromDesk(node, '', lowerFirst(node.note)));
      continue;
    }
    const perRow = PER_ROW[node.name] ?? 4;
    if (node.name === 'book') {
      const book = listInstruments(content).map((item) =>
        file('book', `${item.sym.toLowerCase()}.inst`, instrumentLines(item)),
      );
      folders.push({
        kind: 'folder',
        name: 'book',
        path: 'book',
        note: folderNote('Projects', book.length),
        perRow,
        files: book,
      });
      continue;
    }
    folders.push({
      kind: 'folder',
      name: node.name,
      path: node.path,
      note: node.note,
      perRow,
      files: node.children.map((child) => fromDesk(child, node.path)),
    });
  }
  return [...roots, ...folders];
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
