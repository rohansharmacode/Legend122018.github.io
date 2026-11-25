/*
 * Pure logic for the Reader: pick the page from the window arguments, and cut a project's
 * text into the rows the page shows. Arguments are untrusted. They are only ever compared
 * with known names or shown back as plain text.
 */
import type { Project } from '../../../content/site';
import {
  findInstrument,
  findNode,
  instrumentForFile,
  type DeskFile,
  type Instrument,
} from '../../shared/deskTree';
import { stripStop, upperFirst } from '../../shared/copy';

export type Target =
  | { kind: 'empty' }
  | { kind: 'instrument'; instrument: Instrument }
  | { kind: 'text'; file: DeskFile }
  | { kind: 'missing'; message: string };

export const NO_INSTRUMENT = 'No project with that code.';
export const NO_ARGUMENT = 'Nothing to show. Select a project in the Summary or a file in Files.';

const MAX_SHOWN = 80;

/** A copy of visitor input that is safe to show: one line, limited length. */
function shown(value: string): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  return clean.length > MAX_SHOWN ? `${clean.slice(0, MAX_SHOWN)}...` : clean;
}

/** Window arguments. A missing key and an undefined value mean the same thing. */
export type ReaderArgs = Readonly<Record<string, string | undefined>>;

/** The first value that holds text. A blank value counts as missing. */
function firstText(...values: Array<string | undefined>): string | undefined {
  return values.find((value) => typeof value === 'string' && value.trim() !== '');
}

/**
 * Which page to show.
 *   path (or file)  a path in the desk tree: "book/mmsim.inst", "tape/2026-10-accel.txt"
 *   sym (or id)     an instrument symbol or a project id: "MMSIM", "market-making-simulator"
 * A path wins over a symbol.
 */
export function resolveTarget(args: ReaderArgs | undefined): Target {
  const path = firstText(args?.path, args?.file);
  if (path) {
    const node = findNode(path);
    if (!node) {
      return { kind: 'missing', message: `No file at "${shown(path)}".` };
    }
    if (node.kind === 'folder') {
      return { kind: 'missing', message: `"${shown(path)}" is a folder.` };
    }
    const instrument = instrumentForFile(node);
    return instrument ? { kind: 'instrument', instrument } : { kind: 'text', file: node };
  }

  const key = firstText(args?.sym, args?.id);
  if (key) {
    const instrument = findInstrument(key);
    return instrument
      ? { kind: 'instrument', instrument }
      : { kind: 'missing', message: NO_INSTRUMENT };
  }

  return { kind: 'empty' };
}

/** This closing line is shown at the foot of the page when a project's status carries it. */
export const ADVICE_NOTE = 'A student exercise, not investment advice.';

/** Split a project's status from the closing note, when it has one. */
export function splitStatus(result: string): { status: string; note?: string } {
  if (result.endsWith(ADVICE_NOTE) && result.length > ADVICE_NOTE.length) {
    return { status: result.slice(0, -ADVICE_NOTE.length).trim(), note: ADVICE_NOTE };
  }
  return { status: result };
}

/**
 * The Figures tab: each clause of the status that holds a number, on its own row, with the
 * words around it as its unit. Then any "built with" entry that holds a number.
 * The text is cut, never reworded, so no row can say more than site.ts does.
 */
export function figureRows(project: Project): string[] {
  const clauses = splitStatus(project.result)
    .status.split(/\.\s+|;\s+|,\s+|\s+and\s+/)
    .concat(project.builtWith);
  return clauses
    .map((clause) => stripStop(clause.trim()))
    .filter((clause) => /\d/.test(clause))
    .map(upperFirst);
}

/** A piece of a line of text. Set `href` when the piece is a web address. */
export interface TextPart {
  text: string;
  href?: string;
}

const WEB_ADDRESS = /https?:\/\/\S+/g;

/** Cut a line into plain text and web addresses, so each address can be a real link. */
export function splitLinks(line: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  for (const found of line.matchAll(WEB_ADDRESS)) {
    const start = found.index ?? 0;
    if (start > last) {
      parts.push({ text: line.slice(last, start) });
    }
    parts.push({ text: found[0], href: found[0] });
    last = start + found[0].length;
  }
  if (last < line.length || parts.length === 0) {
    parts.push({ text: line.slice(last) });
  }
  return parts;
}

/** "GitHub" for a repository link, "Website" for anything else. */
export function linkLabel(href: string): string {
  try {
    return new URL(href).hostname === 'github.com' ? 'GitHub' : 'Website';
  } catch {
    return 'Website';
  }
}
