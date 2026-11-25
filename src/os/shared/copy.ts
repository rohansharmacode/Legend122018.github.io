/*
 * Small text helpers shared by the five content apps (home, files, viewer, results, contact).
 * Every helper reads src/content/site.ts. No fact is typed here.
 */
import {
  competitions,
  education,
  experience,
  links,
  type DemoAppId,
  type EducationEntry,
  type SiteLink,
} from '../../content/site';
import { getApp } from '../registry';

/**
 * Labels of the buttons that open the three demo apps. Each starts with the app's name from
 * the registry and says what the window holds: "Market maker demo", "Chess demo", "Orbit sketch".
 */
export const DEMO_LABELS: Readonly<Record<DemoAppId, string>> = {
  orderbook: `${getApp('orderbook').title} demo`,
  chess: `${getApp('chess').title} demo`,
  orbit: `${getApp('orbit').title} sketch`,
};

/**
 * Lower the first letter when the first word is an ordinary capitalised word.
 * "Building a bot" gives "building a bot". "UK final", "OpenAI day" and "C++ bot" stay as given.
 * A plain proper noun ("Imperial") cannot be told apart and is lowered too.
 */
export function lowerFirst(text: string): string {
  const firstWord = text.split(/\s/)[0] ?? '';
  return /^[A-Z][a-z]*[.,;:!?]?$/.test(firstWord)
    ? text.charAt(0).toLowerCase() + text.slice(1)
    : text;
}

export function upperFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Remove one trailing full stop. */
export function stripStop(text: string): string {
  return text.endsWith('.') ? text.slice(0, -1) : text;
}

/** Close a sentence with a full stop, unless it already ends with ".", "!" or "?". */
export function withStop(text: string): string {
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

/** The part of a name before its first comma: "Accel AI Innovate, London" gives "Accel AI Innovate". */
export function beforeComma(text: string): string {
  return text.split(', ')[0] ?? text;
}

/**
 * Board notation for a placing. Rank and field are kept as given, never turned into a share.
 *   "1st"              gives "1ST"
 *   "4th of 500"       gives "4/500"
 *   "10th of 1,310"    gives "10/1310"
 *   "4th of about 200" gives "4/~200"
 * Anything else comes back in capitals, unchanged.
 */
export function compactPlace(place: string): string {
  const match = /^(\d+)(?:st|nd|rd|th)(?: of (about )?(\d[\d,]*))?$/i.exec(place.trim());
  if (!match) {
    return place.trim().toUpperCase();
  }
  const [, rank, about, field] = match;
  if (!field) {
    return place.trim().toUpperCase();
  }
  return `${rank}/${about ? '~' : ''}${field.replaceAll(',', '')}`;
}

/** "Engineering, Imperial College London. Year 1." from the first education entry. */
export function courseLine(entry: EducationEntry | undefined = education[0]): string {
  if (!entry) {
    return '';
  }
  const parts = entry.course.split(', ');
  const [subject, year] = parts;
  if (parts.length === 2 && subject && year) {
    return `${subject}, ${entry.school}. ${year}.`;
  }
  return `${entry.course}, ${entry.school}.`;
}

/** Work in progress, one full line each: open competitions, then the lead role. */
export function currentLines(): string[] {
  const lines = competitions
    .filter((competition) => competition.inProgress)
    .map(
      (competition) =>
        `${competition.name}, ${competition.date}: ${withStop(lowerFirst(competition.summary))} ${withStop(competition.result)}`,
    );
  const lead = experience[0];
  if (lead) {
    const when = lead.dates ? `, ${lead.dates}` : '';
    lines.push(`${beforeComma(lead.organisation)}${when}: ${lead.role}.`);
  }
  return lines;
}

/** The same work in one short line, for the Summary. */
export function currentShort(): string {
  const parts = competitions
    .filter((competition) => competition.inProgress)
    .map((competition) => `${competition.name} (${lowerFirst(stripStop(competition.result))}).`);
  const lead = experience[0];
  if (lead) {
    parts.push(`${lead.role}, ${beforeComma(lead.organisation)}.`);
  }
  return parts.join(' ');
}

/** A web address without its scheme, "www." or trailing slash. For display only. */
export function shortUrl(href: string): string {
  return href
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/$/, '');
}

export function linkById(id: SiteLink['id']): SiteLink | undefined {
  return links.find((link) => link.id === id);
}

/** The two profile links shown beside the email address. */
export function profileLinks(): SiteLink[] {
  return links.filter((link) => link.id === 'github' || link.id === 'linkedin');
}

/**
 * The tooltip on a desk tag, for example "Desk tag for Summary. Type TS in the Menu to open it."
 * Help lists every tag under "Words on this desk".
 */
export function tagTip(tag: string, name: string): string {
  return `Desk tag for ${name}. Type ${tag} in the Menu to open it.`;
}
