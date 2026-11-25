/*
 * Text builders shared by the commands and the virtual files.
 * Every fact comes from the content model that is passed in.
 */
import type { Site } from '../../../content/site';
import { listInstruments, type Instrument } from './names';

/** One line in the Console log. */
export interface OutputLine {
  text: string;
  /** Part of the text to show as a real link. */
  link?: { text: string; href: string };
}

export function out(text: string): OutputLine {
  return { text };
}

/** Pad every column but the last, so the rows line up in a mono face. */
export function table(rows: readonly (readonly string[])[]): string[] {
  const widths: number[] = [];
  for (const row of rows) {
    row.forEach((cell, index) => {
      widths[index] = Math.max(widths[index] ?? 0, cell.length);
    });
  }
  return rows.map((row) =>
    row
      .map((cell, index) =>
        index === row.length - 1 ? cell : cell.padEnd((widths[index] ?? 0) + 2),
      )
      .join(''),
  );
}

/** "Cambridge Battlecode 2026a, final at the Cambridge Union" gives "Cambridge Battlecode 2026a". */
export function beforeComma(text: string): string {
  return (text.split(',')[0] ?? text).trim();
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

export function introLines(content: Site): OutputLine[] {
  return [out(content.identity.name), out(content.identity.headline)];
}

/** Work in progress: open competitions, then the lead role. */
export function currentLines(content: Site): OutputLine[] {
  const lines = content.competitions
    .filter((item) => item.inProgress)
    .map((item) => out(`${item.name}, ${item.date}: ${lowerFirst(item.summary)} ${item.result}.`));
  const lead = content.experience[0];
  if (lead) {
    const where = beforeComma(lead.organisation);
    const when = lead.dates ? `, ${lead.dates}` : '';
    lines.push(out(`${where}${when}: ${lead.role}.`));
  }
  return lines;
}

const LINK_ORDER = ['email', 'github', 'linkedin'];

/** Email and two links. The address and each URL are real links in the log. */
export function linkLines(content: Site): OutputLine[] {
  const lines: OutputLine[] = [];
  for (const id of LINK_ORDER) {
    const link = content.links.find((item) => item.id === id);
    if (link) {
      const shown = link.id === 'email' ? link.text : link.href;
      lines.push({
        text: `${link.label.padEnd(10)}${shown}`,
        link: { text: shown, href: link.href },
      });
    }
  }
  return lines;
}

/** The watchlist as text. */
export function bookLines(content: Site): OutputLine[] {
  const rows = listInstruments(content).map((item) => [item.sym, item.project.name, item.last]);
  return table([['SYM', 'INSTRUMENT', 'LAST'], ...rows]).map(out);
}

export function quoteLine(instrument: Instrument): OutputLine {
  return out(`${instrument.sym}  ${instrument.project.name}. ${instrument.project.result}`);
}

/** Competition results, in the order of the content model (newest first). */
export function tapeLines(content: Site): OutputLine[] {
  const rows = content.competitions.map((item) => [
    item.date,
    beforeComma(item.name),
    (item.result.split(';')[0] ?? item.result).trim(),
  ]);
  return table([['DATE', 'EVENT', 'RESULT'], ...rows]).map(out);
}
