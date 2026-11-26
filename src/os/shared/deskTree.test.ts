import { describe, expect, it } from 'vitest';
import {
  awards,
  competitions,
  experience,
  identity,
  projects,
  skills,
} from '../../content/site';
import {
  ABOUT_PATH,
  datePrefix,
  deskTree,
  findInstrument,
  findNode,
  instruments,
  normalisePath,
  symbolFor,
  type DeskFile,
  type DeskFolder,
} from './deskTree';

function folder(name: string): DeskFolder {
  const node = deskTree.find((item) => item.kind === 'folder' && item.name === name);
  if (!node || node.kind !== 'folder') {
    throw new Error(`No folder called ${name}.`);
  }
  return node;
}

function fileAt(path: string): DeskFile {
  const node = findNode(path);
  if (!node || node.kind !== 'file') {
    throw new Error(`No file at ${path}.`);
  }
  return node;
}

function allFiles(): DeskFile[] {
  return deskTree.flatMap((node) => (node.kind === 'folder' ? node.children : [node]));
}

describe('desk tree', () => {
  it('has four folders, then three root files', () => {
    expect(deskTree.map((node) => `${node.kind}:${node.name}`)).toEqual([
      'folder:book',
      'folder:tape',
      'folder:seats',
      'folder:record',
      'file:current.txt',
      'file:contact.txt',
      'file:about-this-site.txt',
    ]);
    expect(ABOUT_PATH).toBe('about-this-site.txt');
  });

  it('counts each folder from the content model', () => {
    expect(folder('book').children).toHaveLength(projects.length);
    expect(folder('book').note).toBe(`Projects, ${projects.length} files`);
    expect(folder('tape').children).toHaveLength(competitions.length);
    expect(folder('tape').note).toBe(`Competitions, ${competitions.length} files`);
    expect(folder('seats').children).toHaveLength(experience.length);
    expect(folder('seats').note).toBe(`Experience, ${experience.length} files`);
    expect(folder('record').note).toBe('Bio, education and awards, 6 files');
  });

  it('names the files as the design does', () => {
    expect(folder('book').children.map((item) => item.name)).toEqual([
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
    expect(folder('tape').children.map((item) => item.name)).toEqual([
      '2026-11-milkwars.txt',
      '2026-11-battlecode.txt',
      '2026-11-devday.txt',
      '2026-10-xrlabs.txt',
      '2026-10-accel.txt',
      '2026-10-robomasters.txt',
      '2026-09-chessathon.txt',
    ]);
    expect(folder('seats').children.map((item) => item.name)).toEqual([
      'qtx.txt',
      'hrt-visit.txt',
      'ascendia.txt',
      'big-fish.txt',
      'private-tuition.txt',
      'bae-systems.txt',
      'mbda.txt',
    ]);
    expect(folder('record').children.map((item) => item.name)).toEqual([
      'long-bio.txt',
      'education.txt',
      'awards.txt',
      'skills.txt',
      'interests.txt',
      'communities.txt',
    ]);
  });

  it('gives every node a unique lower case path and every file some text', () => {
    const folders = deskTree.filter((node) => node.kind === 'folder');
    const paths = [...folders, ...allFiles()].map((node) => node.path);
    expect(new Set(paths).size).toBe(paths.length);
    for (const item of allFiles()) {
      expect(item.path).toBe(item.path.toLowerCase());
      expect(item.note.length).toBeGreaterThan(0);
      expect(item.lines.join('').length).toBeGreaterThan(0);
    }
  });

  it('gives every project a unique symbol', () => {
    const symbols = projects.map((project) => symbolFor(project.id));
    expect(new Set(symbols).size).toBe(projects.length);
    for (const symbol of symbols) {
      expect(symbol).toMatch(/^[A-Z0-9]{2,6}$/);
    }
    expect(instruments().map((item) => item.project.id)).toEqual(projects.map((item) => item.id));
  });
});

describe('file text', () => {
  it('builds the long bio from the content model, and lists the desk fonts', () => {
    const about = fileAt('about-this-site.txt').lines;
    expect(about).toContain('  Pixelify Sans, for the brand and headings in windows');
    expect(about).toContain('  Atkinson Hyperlegible Mono, for the interface, window titles and figures');
    expect(about).toContain('  Instrument Sans, for prose');
    expect(about.join('\n')).not.toContain('Doto');
    const longBio = fileAt('record/long-bio.txt').lines;
    for (const paragraph of identity.longBio) {
      expect(longBio).toContain(paragraph);
    }
  });

  it('prints a date line for a role only when the content model has one', () => {
    const seats = folder('seats').children;
    experience.forEach((role, index) => {
      const lines = seats[index]?.lines ?? [];
      expect(lines).toContain(role.summary);
      if (role.dates) {
        expect(lines).toContain(role.dates);
      } else {
        // No year of any kind in a file whose dates are not confirmed.
        expect(lines.join('\n')).not.toMatch(/\b(19|20)\d{2}\b/);
      }
    });
    expect(experience.some((role) => !role.dates)).toBe(true);
  });

  it('keeps the office visit file to its own entry', () => {
    const visit = experience.find((role) => role.id === 'hrt-visit');
    expect(visit).toBeDefined();
    expect(fileAt('seats/hrt-visit.txt').lines.filter((line) => line !== '')).toEqual(
      [visit?.role, visit?.organisation, visit?.dates, visit?.summary].filter(Boolean),
    );
  });

  it('writes skills as one short text group per area, and awards one per line', () => {
    expect(fileAt('record/skills.txt').lines).toHaveLength(skills.length);
    expect(fileAt('record/awards.txt').lines).toHaveLength(awards.length);
  });

  it('shows a link in contact.txt for email, GitHub and LinkedIn only', () => {
    const wire = fileAt('contact.txt').lines;
    expect(wire).toHaveLength(3);
    expect(wire[0]).toContain(identity.email);
    expect(wire.join('\n')).not.toMatch(/x\.com|twitter/i);
  });

  it('says "No public link." in an instrument file without a link', () => {
    for (const item of instruments()) {
      const last = item.file.lines.at(-1);
      expect(last).toBe(item.project.link ?? 'No public link.');
    }
  });
});

describe('paths and lookups', () => {
  it('tidies a path', () => {
    expect(normalisePath(' desk:/Book/MMSIM.inst ')).toBe('book/mmsim.inst');
    expect(normalisePath('/book/')).toBe('book');
    expect(normalisePath('./contact.txt')).toBe('contact.txt');
    expect(normalisePath('tape\\2026-10-accel.txt')).toBe('tape/2026-10-accel.txt');
  });

  it('finds files and folders, and nothing else', () => {
    expect(findNode('book')?.kind).toBe('folder');
    expect(findNode('desk:/book/mmsim.inst')?.kind).toBe('file');
    expect(findNode('about-this-site.txt')?.name).toBe('about-this-site.txt');
    expect(findNode('tearsheet.txt')).toBeUndefined();
    expect(findNode('wire.txt')).toBeUndefined();
    expect(findNode('book/nothing.inst')).toBeUndefined();
    expect(findNode('../secrets')).toBeUndefined();
    expect(findNode('')).toBeUndefined();
  });

  it('finds an instrument by symbol in any case, or by project id', () => {
    expect(findInstrument('mmsim')?.project.id).toBe('market-making-simulator');
    expect(findInstrument(' MMSIM ')?.file.path).toBe('book/mmsim.inst');
    expect(findInstrument('chess-engine')?.symbol).toBe('CHESS');
    expect(findInstrument('XYZ')).toBeUndefined();
    expect(findInstrument('')).toBeUndefined();
  });
});

describe('datePrefix', () => {
  it('reads a month and a year', () => {
    expect(datePrefix('Sep 2026')).toBe('2026-09');
    expect(datePrefix('24 Oct 2026')).toBe('2026-10');
  });

  it('takes the last month of a range', () => {
    expect(datePrefix('Oct to Nov 2026')).toBe('2026-11');
  });

  it('gives nothing for a date it cannot read', () => {
    expect(datePrefix('soon')).toBe('');
    expect(datePrefix('2026')).toBe('');
  });
});
