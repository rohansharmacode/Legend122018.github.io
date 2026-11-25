import { describe, expect, it } from 'vitest';
import { site, type Site } from '../../../content/site';
import { findNode } from '../../shared/deskTree';
import { APP_IDS } from '../../types';
import { APPS, SYMBOLS, findInstrument, listInstruments } from './names';
import { beforeComma, table } from './text';
import {
  buildTree,
  filePaths,
  lookUp,
  normalisePath,
  treeLines,
  type TreeEntry,
  type TreeFile,
  type TreeFolder,
} from './tree';

function folder(tree: readonly TreeEntry[], name: string): TreeFolder {
  const found = tree.find((entry) => entry.kind === 'folder' && entry.name === name);
  if (!found || found.kind !== 'folder') {
    throw new Error(`No folder "${name}".`);
  }
  return found;
}

function fileAt(tree: readonly TreeEntry[], path: string): TreeFile {
  const found = lookUp(tree, path);
  if (found.kind !== 'file') {
    throw new Error(`No file at "${path}".`);
  }
  return found.file;
}

function textOf(file: TreeFile): string {
  return file.lines.map((line) => line.text).join('\n');
}

describe('app names', () => {
  it('names every app once, with a unique mnemonic', () => {
    expect(APPS.map((app) => app.id)).toEqual([...APP_IDS]);
    expect(new Set(APPS.map((app) => app.mnemonic)).size).toBe(APPS.length);
  });
});

describe('watchlist symbols', () => {
  it('joins all 15 symbols to a project in the content model', () => {
    expect(SYMBOLS).toHaveLength(15);
    expect(listInstruments(site).map((item) => item.sym)).toEqual(SYMBOLS.map((item) => item.sym));
    expect(new Set(SYMBOLS.map((item) => item.projectId)).size).toBe(15);
  });

  it('covers every project in the content model', () => {
    const covered = new Set(SYMBOLS.map((item) => item.projectId));
    expect(site.projects.filter((project) => !covered.has(project.id))).toEqual([]);
  });

  it('backs every Last figure with text from the project', () => {
    // Symbol, then words that must appear in the project's own text.
    const evidence: Record<string, string> = {
      ORBIT: '4th of about 200',
      MMSIM: 'Sharpe 2.2',
      CHESS: '4th of 500',
      BCODE: '10th of 1,310',
      TIPS: '113 fps',
      SHIFT: '23 tests',
      PORT: 'Sharpe 0.97',
      MELR: '10-year DCF',
      BADM: 'CREST Gold',
      LAP: 'Live',
      F360: 'In progress',
      GECKO: 'prototype',
      PIEZO: 'In progress',
      FEMTO: '250 kg',
      CRYO: 'EPQ graded A*',
    };
    for (const item of listInstruments(site)) {
      const proof = evidence[item.sym];
      const { project } = item;
      const text = [project.summary, project.result, ...project.builtWith].join(' ').toLowerCase();
      expect(proof, item.sym).toBeDefined();
      expect(text, item.sym).toContain((proof ?? '').toLowerCase());
    }
  });

  it('finds a symbol in any case and skips one whose project is gone', () => {
    expect(findInstrument(site, ' mmsim ')?.project.id).toBe('market-making-simulator');
    expect(findInstrument(site, 'XYZ')).toBeUndefined();
    const fewer: Site = { ...site, projects: site.projects.filter((item) => item.id !== 'orbit') };
    expect(findInstrument(fewer, 'ORBIT')).toBeUndefined();
    expect(listInstruments(fewer)).toHaveLength(14);
  });
});

describe('table', () => {
  it('pads every column but the last', () => {
    expect(table([['A', 'BB', 'C'], ['AAA', 'B', 'CCC']])).toEqual(['A    BB  C', 'AAA  B   CCC']);
  });
});

describe('virtual file tree', () => {
  const tree = buildTree(site);

  it('has the root files and the four folders, in order', () => {
    expect(tree.map((entry) => (entry.kind === 'folder' ? `${entry.name}/` : entry.name))).toEqual([
      'current.txt',
      'contact.txt',
      'about-this-site.txt',
      'book/',
      'tape/',
      'seats/',
      'record/',
    ]);
  });

  it('counts what each folder holds', () => {
    expect(folder(tree, 'book').note).toBe('Projects, 15 files');
    expect(folder(tree, 'tape').note).toBe('Competitions, 7 files');
    expect(folder(tree, 'seats').note).toBe('Experience, 7 files');
    expect(folder(tree, 'record').note).toBe('Bio, education and awards, 6 files');
    expect(filePaths(tree)).toHaveLength(3 + 15 + 7 + 7 + 6);
  });

  it('names the files as the design does', () => {
    expect(folder(tree, 'book').files.map((file) => file.name)).toEqual([
      'orbit.inst',
      'mmsim.inst',
      'chess.inst',
      'bcode.inst',
      'tips.inst',
      'shift.inst',
      'port.inst',
      'melr.inst',
      'badm.inst',
      'lap.inst',
      'f360.inst',
      'gecko.inst',
      'piezo.inst',
      'femto.inst',
      'cryo.inst',
    ]);
    expect(folder(tree, 'tape').files.map((file) => file.name)).toEqual([
      '2026-11-milkwars.txt',
      '2026-11-battlecode.txt',
      '2026-11-devday.txt',
      '2026-10-xrlabs.txt',
      '2026-10-accel.txt',
      '2026-10-robomasters.txt',
      '2026-09-chessathon.txt',
    ]);
    expect(folder(tree, 'seats').files.map((file) => file.name)).toEqual([
      'qtx.txt',
      'hrt-visit.txt',
      'ascendia.txt',
      'big-fish.txt',
      'private-tuition.txt',
      'bae-systems.txt',
      'mbda.txt',
    ]);
    expect(folder(tree, 'record').files.map((file) => file.name)).toEqual([
      'long-bio.txt',
      'education.txt',
      'awards.txt',
      'skills.txt',
      'interests.txt',
      'communities.txt',
    ]);
  });

  it('keeps the tape files in the order of the content model, with a matching date', () => {
    const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    const files = folder(tree, 'tape').files;
    site.competitions.forEach((competition, index) => {
      const file = files[index];
      expect(file?.lines[0]?.text).toBe(competition.name);
      const [year, month] = (file?.name ?? '').split('-');
      const monthName = months[Number(month) - 1] ?? 'none';
      expect(competition.date.toLowerCase()).toContain(`${monthName} ${year}`);
    });
  });

  it('prints an instrument with its fields and its link', () => {
    const project = site.projects.find((item) => item.id === 'market-making-simulator');
    const file = fileAt(tree, 'book/mmsim.inst');
    expect(file.lines.map((line) => line.text)).toEqual([
      'MMSIM  Market-making simulator',
      `What it is  ${project?.summary}`,
      `Built with  ${project?.builtWith.join(', ')}`,
      `Status      ${project?.result}`,
      `Link        ${project?.link}`,
    ]);
    expect(file.lines[4]?.link).toEqual({ text: project?.link, href: project?.link });
  });

  it('says when an instrument has no public link, and leaves out an empty tool list', () => {
    expect(textOf(fileAt(tree, 'book/bcode.inst'))).toContain('Link        No public link.');
    for (const item of listInstruments(site)) {
      const text = textOf(fileAt(tree, `book/${item.sym.toLowerCase()}.inst`));
      expect(text.includes('No public link.'), item.sym).toBe(!item.project.link);
      expect(text.includes('Built with'), item.sym).toBe(item.project.builtWith.length > 0);
    }
  });

  it('gives each seat only its own entry, with dates only when the content has them', () => {
    const files = folder(tree, 'seats').files;
    site.experience.forEach((entry, index) => {
      const lines = files[index]?.lines.map((line) => line.text) ?? [];
      expect(lines).toEqual(
        entry.dates
          ? [entry.role, entry.organisation, entry.dates, '', entry.summary]
          : [entry.role, entry.organisation, '', entry.summary],
      );
    });
    const undated = site.experience.filter((entry) => !entry.dates);
    expect(undated.length).toBeGreaterThan(0);
    for (const name of ['big-fish.txt', 'private-tuition.txt']) {
      expect(textOf(fileAt(tree, `seats/${name}`))).not.toMatch(/\b(19|20)\d\d\b/);
    }
  });

  it('never names a competition inside a seat file', () => {
    for (const file of folder(tree, 'seats').files) {
      for (const competition of site.competitions) {
        expect(textOf(file), file.name).not.toContain(beforeComma(competition.name));
      }
    }
  });

  it('builds the root files and the record from the content', () => {
    expect(textOf(fileAt(tree, 'contact.txt'))).toContain(site.identity.email);
    expect(fileAt(tree, 'record/skills.txt').lines).toHaveLength(5);
    expect(fileAt(tree, 'record/awards.txt').lines).toHaveLength(site.awards.length);
    expect(textOf(fileAt(tree, 'record/long-bio.txt'))).toBe(site.identity.longBio.join('\n\n'));
    expect(textOf(fileAt(tree, 'record/communities.txt'))).toContain('Claude Builders Club (committee)');
    expect(textOf(fileAt(tree, 'record/education.txt'))).toContain('Engineering, Year 1');
    expect(fileAt(tree, 'record/interests.txt').lines.map((line) => line.text)).toEqual(site.interests);
  });

  it('ends about-this-site.txt with the hint about the two hidden things, and a clue', () => {
    const lines = fileAt(tree, 'about-this-site.txt').lines;
    expect(textOf(fileAt(tree, 'about-this-site.txt'))).not.toContain('Doto');
    expect(lines[lines.length - 2]?.text).toBe('Two things on this desk are not in help.');
    expect(lines[lines.length - 1]?.text).toBe(
      'One is a word typed in the Console. The other needs a very large order in the Market maker.',
    );
  });

  it('prints every file but the projects word for word as Files and the Reader show it', () => {
    for (const path of filePaths(tree)) {
      if (path.startsWith('book/')) {
        continue;
      }
      const shared = findNode(path);
      expect(shared?.kind, path).toBe('file');
      if (shared?.kind === 'file') {
        expect(fileAt(tree, path).lines.map((line) => line.text), path).toEqual(shared.lines);
      }
    }
  });

  it('makes each web address in a file a real link, and leaves the email address as text', () => {
    const lines = fileAt(tree, 'contact.txt').lines;
    const github = site.links.find((link) => link.id === 'github');
    const withGitHub = lines.find((line) => line.text.includes(github?.href ?? 'none'));
    expect(withGitHub?.link).toEqual({ text: github?.href, href: github?.href });
    const withEmail = lines.find((line) => line.text.includes(site.identity.email));
    expect(withEmail?.link).toBeUndefined();
  });

  it('follows the content when it changes', () => {
    const fewer: Site = { ...site, projects: site.projects.slice(0, 1) };
    const small = buildTree(fewer);
    expect(folder(small, 'book').note).toBe('Projects, 1 file');
    expect(folder(small, 'book').files.map((file) => file.name)).toEqual(['orbit.inst']);
  });
});

describe('paths', () => {
  const tree = buildTree(site);

  it('tidies a typed path', () => {
    expect(normalisePath('contact.txt')).toBe('contact.txt');
    expect(normalisePath('  desk:/Book/MMSIM.inst ')).toBe('book/mmsim.inst');
    expect(normalisePath('./book/mmsim.inst')).toBe('book/mmsim.inst');
    expect(normalisePath('/book//mmsim.inst/')).toBe('book/mmsim.inst');
    expect(normalisePath('book\\mmsim.inst')).toBe('book/mmsim.inst');
    expect(normalisePath('desk:/')).toBe('');
  });

  it('tells a file from a folder from nothing', () => {
    expect(lookUp(tree, 'contact.txt').kind).toBe('file');
    expect(lookUp(tree, 'wire.txt').kind).toBe('missing');
    expect(lookUp(tree, 'DESK:/tape/2026-09-chessathon.txt').kind).toBe('file');
    expect(lookUp(tree, 'book').kind).toBe('folder');
    expect(lookUp(tree, 'book/').kind).toBe('folder');
    expect(lookUp(tree, '/').kind).toBe('folder');
    expect(lookUp(tree, 'mmsim.inst').kind).toBe('missing');
    expect(lookUp(tree, 'book/nope.inst').kind).toBe('missing');
    expect(lookUp(tree, '../secret').kind).toBe('missing');
  });
});

describe('tree as text', () => {
  const lines = treeLines(buildTree(site));

  it('starts at the root and lists root files with a note', () => {
    expect(lines[0]).toBe('desk:/');
    expect(lines[1]).toBe('  current.txt          work in progress');
    expect(lines).toContain('  contact.txt          email and links');
  });

  it('lists each folder with its count, then its files in columns', () => {
    const book = lines.indexOf('  book/                Projects, 15 files');
    expect(book).toBeGreaterThan(0);
    expect(lines[book + 1]).toBe('    orbit.inst  mmsim.inst  chess.inst  bcode.inst  tips.inst');
    expect(lines[book + 2]).toBe('    shift.inst  port.inst   melr.inst   badm.inst   lap.inst');
    expect(lines).toContain('  tape/                Competitions, 7 files');
    expect(lines).toContain('  seats/               Experience, 7 files');
    expect(lines).toContain('  record/              Bio, education and awards, 6 files');
    expect(lines[lines.length - 1]).toBe('    interests.txt    communities.txt');
  });

  it('shows every file name once', () => {
    const text = lines.join('\n');
    for (const path of filePaths(buildTree(site))) {
      const name = path.split('/').pop() ?? path;
      expect(text.split(name)).toHaveLength(2);
    }
  });
});
