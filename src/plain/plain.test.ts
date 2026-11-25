// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  competitions,
  education,
  experience,
  headlineResults,
  identity,
  links,
  meta,
  projects,
  tickerItems,
} from '../content/site';
import {
  OG_IMAGE_SIZE,
  SECTIONS,
  THEME_COLOUR,
  displayUrl,
  ogImageAlt,
  ogLocale,
  profileLinks,
  projectLinkLabel,
  resultCells,
} from './plain';
import { GET as robots } from '../pages/robots.txt';

function read(path: string): string {
  return readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
}

describe('resultCells', () => {
  it('pairs each lead result with its short figure from the ticker', () => {
    const cells = resultCells(headlineResults, tickerItems);
    expect(cells.length).toBe(headlineResults.length);
    for (const [index, cell] of cells.entries()) {
      const result = headlineResults[index];
      const item = tickerItems.find((entry) => entry.detail === result?.sentence);
      // Every lead result has a ticker twin today. If one goes missing, the page still works.
      expect(item).toBeDefined();
      expect(cell.figure).toBe(item?.value);
      expect(cell.caption).toBe(result?.sentence);
    }
  });

  it('falls back to the place when no ticker item says the same sentence', () => {
    const result = { id: 'x', place: '2nd of 9', event: 'Test event', sentence: '2nd of 9 at a test.' };
    expect(resultCells([result], [])).toEqual([{ figure: '2nd of 9', caption: '2nd of 9 at a test.' }]);
    const other = { label: 'OTHER', value: '1/2', detail: 'Another sentence.' };
    expect(resultCells([result], [other])[0]?.figure).toBe('2nd of 9');
  });
});

describe('profileLinks', () => {
  it('gives email, GitHub and LinkedIn in that order and leaves the website out', () => {
    expect(profileLinks(links).map((link) => link.id)).toEqual(['email', 'github', 'linkedin']);
    expect(profileLinks([...links].reverse()).map((link) => link.id)).toEqual([
      'email',
      'github',
      'linkedin',
    ]);
  });

  it('copes with a missing link', () => {
    const noEmail = links.filter((link) => link.id !== 'email');
    expect(profileLinks(noEmail).map((link) => link.id)).toEqual(['github', 'linkedin']);
  });
});

describe('displayUrl', () => {
  it('drops the scheme, a leading www and trailing slashes', () => {
    expect(displayUrl('https://www.example.com/in/someone/')).toBe('example.com/in/someone');
    expect(displayUrl('http://example.com')).toBe('example.com');
    expect(displayUrl('HTTPS://WWW.example.com//')).toBe('example.com');
  });

  it('keeps the path and any www that is not at the start', () => {
    expect(displayUrl('https://example.com/www.thing/tree/a-b')).toBe('example.com/www.thing/tree/a-b');
  });

  it('never leaves a scheme on a profile link from the content model', () => {
    for (const link of profileLinks(links).filter((entry) => entry.id !== 'email')) {
      const shown = displayUrl(link.href);
      expect(shown).not.toMatch(/^https?:|^www\.|\/$/);
      expect(link.href).toContain(shown);
    }
  });
});

describe('projectLinkLabel', () => {
  it('says where the link goes', () => {
    expect(projectLinkLabel({ name: 'Thing', link: 'https://github.com/someone/thing' })).toBe(
      'Thing on GitHub',
    );
    expect(projectLinkLabel({ name: 'Thing', link: 'https://www.github.com/someone/thing' })).toBe(
      'Thing on GitHub',
    );
    expect(projectLinkLabel({ name: 'Thing', link: 'https://someone.github.io/thing/' })).toBe(
      'Thing site',
    );
    expect(projectLinkLabel({ name: 'Thing', link: 'https://thing.example' })).toBe('Thing site');
  });

  it('gives null for no link, a broken link or a link that is not https', () => {
    expect(projectLinkLabel({ name: 'Thing' })).toBeNull();
    expect(projectLinkLabel({ name: 'Thing', link: 'not a url' })).toBeNull();
    expect(projectLinkLabel({ name: 'Thing', link: 'http://thing.example' })).toBeNull();
    expect(projectLinkLabel({ name: 'Thing', link: 'javascript:alert(1)' })).toBeNull();
  });

  it('labels every linked project in the content model, and only those', () => {
    for (const project of projects) {
      const label = projectLinkLabel(project);
      if (project.link === undefined) {
        expect(label).toBeNull();
      } else {
        expect(label).toContain(project.name);
      }
    }
  });
});

describe('head values', () => {
  it('builds the image alt text from the name and the lead results', () => {
    const alt = ogImageAlt(identity, headlineResults);
    expect(alt.startsWith(`${identity.name}. `)).toBe(true);
    for (const result of headlineResults) {
      expect(alt).toContain(result.sentence);
    }
  });

  it('turns the language tag into an Open Graph locale', () => {
    expect(ogLocale(meta.lang)).toBe('en_GB');
    expect(ogLocale('en-gb')).toBe('en_GB');
    expect(ogLocale('en')).toBe('en');
  });

  it('keeps only the language and the region of a longer tag', () => {
    expect(ogLocale('en-GB-oxendict')).toBe('en_GB');
    expect(ogLocale('zh-Hant-TW')).toBe('zh_TW');
    expect(ogLocale('es-419')).toBe('es_419');
  });

  it('matches the size of the Open Graph image file', () => {
    const png = readFileSync(fileURLToPath(new URL(`../../public${meta.ogImage}`, import.meta.url)));
    // A PNG stores its width and height as two 32-bit numbers at bytes 16 and 20.
    expect(png.readUInt32BE(16)).toBe(OG_IMAGE_SIZE.width);
    expect(png.readUInt32BE(20)).toBe(OG_IMAGE_SIZE.height);
  });

  it('uses the page background of each theme as the browser theme colour', () => {
    const tokens = read('../styles/tokens.css');
    const backgrounds = [...tokens.matchAll(/--bg:\s*(#[0-9a-f]{6})\s*;/gi)].map((match) =>
      (match[1] ?? '').toUpperCase(),
    );
    // The desk theme comes first. Every later block is the paper theme.
    expect(backgrounds.length).toBeGreaterThanOrEqual(2);
    expect(backgrounds[0]).toBe(THEME_COLOUR.dark);
    expect(new Set(backgrounds.slice(1))).toEqual(new Set([THEME_COLOUR.light]));
  });
});

describe('the page source', () => {
  const page = read('../pages/index.astro');
  const css = read('../styles/plain.css');

  it('has a section for every anchor in the nav, in page order', () => {
    const positions = SECTIONS.map((section) => page.indexOf(`<section id="${section.id}"`));
    expect(positions.every((position) => position > 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(page).toContain('id="home"');
  });

  it('keeps the ids and the boot script that the OS view relies on', () => {
    for (const id of ['plain-root', 'os-root', 'desktop-view', 'main']) {
      expect(page).toContain(`id="${id}"`);
    }
    expect(page).toContain("import '../os/boot';");
  });

  it('hides every script-only button in the markup', () => {
    const buttons = page.match(/<button[^>]*>/g) ?? [];
    expect(buttons.length).toBe(3);
    for (const button of buttons) {
      expect(button).toMatch(/\shidden\s*>$/);
    }
  });

  it('gives each table a caption and scoped header cells', () => {
    const tables = page.match(/<table[\s\S]*?<\/table>/g) ?? [];
    expect(tables.length).toBe(2);
    // "<th" followed by a letter is <thead>, not a header cell.
    const headerCells = (html: string) => html.match(/<th(?![a-z])[^>]*>/g) ?? [];
    for (const table of tables) {
      expect(table).toContain('<caption>');
      const [head = '', body = ''] = table.split('<tbody');
      const columns = headerCells(head);
      const rowHeaders = headerCells(body);
      expect(columns.length).toBeGreaterThan(1);
      expect(columns.every((cell) => cell.includes('scope="col"'))).toBe(true);
      expect(rowHeaders.length).toBe(1);
      expect(rowHeaders[0]).toContain('scope="row"');
      // The row template has one cell for each column.
      expect((body.match(/<t[dh](?![a-z])/g) ?? []).length).toBe(columns.length);
    }
  });

  it('takes its facts from the content model, not from typed text', () => {
    // No name, address or link from the content model may be typed into the page or the layout.
    const typed = [
      identity.name,
      identity.email,
      identity.headline,
      ...links.map((link) => link.href),
      ...competitions.map((competition) => competition.name),
      ...projects.map((project) => project.name),
      ...experience.map((entry) => entry.organisation),
      ...education.map((entry) => entry.school),
    ];
    const sources = [page, read('./Layout.astro'), read('../pages/404.astro')];
    for (const text of typed) {
      expect(text).toBeTruthy();
      for (const source of sources) {
        expect(source).not.toContain(text);
      }
    }
  });

  it('writes no colour value in the stylesheet', () => {
    const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(withoutComments).not.toMatch(/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(|\boklch\(/i);
  });

  it('hides the desktop button without scripting, on small screens and with a coarse pointer', () => {
    const rule = css.match(/@media ([^{]+)\{\s*#desktop-view\s*\{\s*display:\s*none;/);
    expect(rule).not.toBeNull();
    const queries = (rule?.[1] ?? '').split(',').map((query) => query.trim());
    expect(queries).toContain('(scripting: none)');
    expect(queries).toContain('(pointer: coarse)');
    expect(queries.some((query) => query.startsWith('(max-width:'))).toBe(true);
  });

  it('has a print block that drops controls and prints link addresses', () => {
    const print = css.slice(css.indexOf('@media print'));
    expect(print.length).toBeGreaterThan(100);
    expect(print).toMatch(/button\s*\{\s*display:\s*none !important;/);
    expect(print).toContain('attr(href)');
    expect(print).toContain('size: A4');
  });
});

describe('robots.txt', () => {
  it('has one source, the endpoint, so no site address is typed in public/', () => {
    expect(existsSync(fileURLToPath(new URL('../../public/robots.txt', import.meta.url)))).toBe(false);
  });

  it('points at the sitemap of the configured site', async () => {
    const site = new URL(identity.siteUrl);
    const response = await robots({ site } as Parameters<typeof robots>[0]);
    const lines = (await response.text()).split('\n');
    expect(lines).toContain('User-agent: *');
    expect(lines).toContain(`Sitemap: ${identity.siteUrl}sitemap-index.xml`);
  });

  it('is built for the same address as the content model', () => {
    const configured = read('../../astro.config.mjs').match(/\bsite:\s*'([^']+)'/)?.[1] ?? '';
    expect(new URL(configured).href).toBe(identity.siteUrl);
  });
});
