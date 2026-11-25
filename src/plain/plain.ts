/*
 * Pure helpers for the plain view. No DOM access here, so they are easy to test.
 * Every fact comes from src/content/site.ts. Nothing is retyped in this file.
 */
import type { HeadlineResult, Identity, Project, SiteLink, TickerItem } from '../content/site';

/**
 * Browser theme colours for the two schemes. A meta tag cannot read a custom property,
 * so the two values are repeated here. They must equal --bg of the desk and paper themes
 * in src/styles/tokens.css. plain.test.ts checks that.
 */
export const THEME_COLOUR = { dark: '#060C1C', light: '#F5F8FC' } as const;

/** Pixel size of the Open Graph image in public/. */
export const OG_IMAGE_SIZE = { width: 1200, height: 630 } as const;

/** Anchors of the page sections, in page order. */
export const SECTIONS = [
  { id: 'competitions', label: 'Competitions' },
  { id: 'projects', label: 'Projects' },
  { id: 'experience', label: 'Experience' },
  { id: 'about', label: 'About' },
  { id: 'contact', label: 'Contact' },
] as const;

export interface ResultCell {
  /** Short figure, for example "4/500". Shown large and hidden from screen readers. */
  figure: string;
  /** The full sentence. This is the text a screen reader gets. */
  caption: string;
}

/**
 * The lead result cells. Each takes its short figure from the ticker item that says the
 * same sentence. With no such item, the cell falls back to the place ("4th of 500").
 */
export function resultCells(results: HeadlineResult[], ticker: TickerItem[]): ResultCell[] {
  return results.map((result) => {
    const item = ticker.find((entry) => entry.detail === result.sentence);
    return { figure: item?.value ?? result.place, caption: result.sentence };
  });
}

/** Profile links for the top of the page, in a fixed order. The website link is this page, so it is left out. */
export function profileLinks(links: SiteLink[]): SiteLink[] {
  const order: SiteLink['id'][] = ['email', 'github', 'linkedin'];
  return order.flatMap((id) => links.filter((link) => link.id === id));
}

/** A web address as people read it: no scheme, no "www." and no trailing slash. */
export function displayUrl(href: string): string {
  return href
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/+$/, '');
}

/**
 * Link text that says where a project link goes, for example "Orbit site" or
 * "Chess engine on GitHub". Gives null when there is no link or it is not an https address.
 */
export function projectLinkLabel(project: Pick<Project, 'name' | 'link'>): string | null {
  if (project.link === undefined) {
    return null;
  }
  let url: URL;
  try {
    url = new URL(project.link);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') {
    return null;
  }
  const host = url.hostname.replace(/^www\./, '');
  return host === 'github.com' ? `${project.name} on GitHub` : `${project.name} site`;
}

/** Alt text for the Open Graph image: the name, then each lead result as a sentence. */
export function ogImageAlt(identity: Pick<Identity, 'name'>, results: HeadlineResult[]): string {
  return [`${identity.name}.`, ...results.map((result) => result.sentence)].join(' ');
}

/**
 * Turn a language tag ("en-GB") into an Open Graph locale ("en_GB").
 * Only the language and the region are kept. Any other subtag (script, variant) is dropped.
 */
export function ogLocale(lang: string): string {
  const [language = '', ...rest] = lang.split('-');
  const region = rest.find((part) => /^([a-z]{2}|\d{3})$/i.test(part));
  return region ? `${language.toLowerCase()}_${region.toUpperCase()}` : language.toLowerCase();
}
