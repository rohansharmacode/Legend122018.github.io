/*
 * Text builders shared by the commands and the virtual files.
 * Every fact comes from the content model that is passed in.
 */
import type { Site } from '../../../content/site';
import { compactPlace, shortUrl } from '../../shared/copy';
import { listInstruments, type Instrument } from './names';

/** One value on the profile card. */
export interface TicketValue {
  text: string;
  /** A short figure shown in its own column before the text, for example "4/500". */
  figure?: string;
  /** Set when the text is a real link. */
  href?: string;
}

/** One row of the profile card: a key and one or more values. */
export interface TicketRow {
  key: string;
  values: TicketValue[];
}

/** One line in the Console log. */
export interface OutputLine {
  text: string;
  /** Part of the text to show as a real link. */
  link?: { text: string; href: string };
  /** Set on the one line that is the profile card. The log draws it as a card. */
  ticket?: TicketRow[];
  /**
   * A row of help: a command cell and a text cell. The log draws the two as columns, so a
   * wrapped line stays in its column. `text` holds the same row as padded plain text.
   */
  cells?: readonly [string, string];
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

/**
 * Email and two links. The address is plain text, so it can be selected without the log
 * scrolling under it. Each URL is a real link.
 */
export function linkLines(content: Site): OutputLine[] {
  const lines: OutputLine[] = [];
  for (const id of LINK_ORDER) {
    const link = content.links.find((item) => item.id === id);
    if (link) {
      if (link.id === 'email') {
        lines.push(out(`${link.label.padEnd(10)}${link.text}`));
      } else {
        lines.push({
          text: `${link.label.padEnd(10)}${link.href}`,
          link: { text: link.href, href: link.href },
        });
      }
    }
  }
  return lines;
}

/** Every project as text: code, name and headline figure. */
export function bookLines(content: Site): OutputLine[] {
  const rows = listInstruments(content).map((item) => [item.sym, item.project.name, item.last]);
  return table([['CODE', 'PROJECT', 'HEADLINE'], ...rows]).map(out);
}

/** Every role, lead role first: role, organisation and dates. */
export function roleLines(content: Site): OutputLine[] {
  const rows = content.experience.map((item) => [
    item.role,
    beforeComma(item.organisation),
    item.dates ?? '',
  ]);
  return table([['ROLE', 'ORGANISATION', 'DATES'], ...rows]).map((line) => out(line.trimEnd()));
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

/** The title on the profile card. The desk name, not a fact. */
export const TICKET_TITLE = 'RS DESK';

/**
 * The profile card: role, course, position, the four lead results, current work, skills,
 * email and links. Every value is read from the content model. A row with nothing to show
 * is left out. The email address is plain text.
 */
export function ticketRows(content: Site): TicketRow[] {
  const rows: TicketRow[] = [];
  const add = (key: string, values: TicketValue[]) => {
    if (values.length > 0) {
      rows.push({ key, values });
    }
  };

  add('Role', [{ text: beforeComma(content.identity.headline) }]);
  add(
    'Course',
    content.education.slice(0, 1).map((entry) => ({ text: entry.course })),
  );
  add(
    'Position',
    content.experience
      .slice(0, 1)
      .map((entry) => ({ text: `${entry.role}, ${beforeComma(entry.organisation)}` })),
  );
  add(
    'Results',
    content.headlineResults.map((result) => ({
      figure: compactPlace(result.place),
      text: result.event,
    })),
  );
  add(
    'Now',
    content.competitions
      .filter((item) => item.inProgress)
      .map((item) => ({ text: `${item.name}. ${item.result}.` })),
  );
  // The first skill group is the programming one. Each entry starts with the name itself.
  const stack = (content.skills[0]?.skills ?? []).map((skill) => skill.split(' ')[0] ?? skill);
  add('Skills', stack.length > 0 ? [{ text: stack.join(', ') }] : []);

  const link = (id: string) => content.links.find((item) => item.id === id);
  const email = link('email');
  add('Email', email ? [{ text: email.text }] : []);
  for (const id of ['github', 'linkedin']) {
    const found = link(id);
    add(
      found?.label ?? '',
      found ? [{ text: shortUrl(found.href), href: found.href }] : [],
    );
  }
  return rows;
}

/** The ticket as plain text, one line per value. Used where the card cannot be drawn. */
export function ticketText(rows: readonly TicketRow[]): string[] {
  return table(
    rows.flatMap((row) =>
      row.values.map((value, index) => [
        index === 0 ? row.key : '',
        value.figure ? `${value.figure}  ${value.text}` : value.text,
      ]),
    ),
  );
}
