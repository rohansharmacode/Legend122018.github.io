/*
 * Checks that the parts of the desk agree with each other.
 * The shell, the Console and Files share one set of desk names (app names, tags,
 * project codes, file paths). These tests fail if one drifts.
 */
import { describe, expect, it } from 'vitest';
import { site } from '../content/site';
import { APPS, SYMBOLS } from './apps/terminal/names';
import { buildTree, filePaths } from './apps/terminal/tree';
import { registry } from './registry';
import { DEMO_LABELS } from './shared/copy';
import { deskTree, instruments } from './shared/deskTree';
import { watchlist } from './shared/instruments';

describe('desk names', () => {
  it('the Console uses the registry names and mnemonics', () => {
    expect(APPS.map(({ id, name, mnemonic }) => ({ id, name, mnemonic }))).toEqual(
      registry.map((app) => ({ id: app.id, name: app.title, mnemonic: app.mnemonic })),
    );
  });

  it('the demo buttons start with the registry names', () => {
    expect(DEMO_LABELS).toEqual({
      orderbook: 'Market maker demo',
      chess: 'Chess demo',
      orbit: 'Orbit sketch',
    });
    for (const [id, label] of Object.entries(DEMO_LABELS)) {
      expect(label.startsWith(registry.find((app) => app.id === id)?.title ?? '?')).toBe(true);
    }
  });

  it('lists ten apps, each with one plain name and one tag', () => {
    expect(registry).toHaveLength(10);
    expect(registry.map((app) => [app.title, app.mnemonic])).toEqual([
      ['Summary', 'TS'],
      ['Console', 'CLI'],
      ['Files', 'CAB'],
      ['Reader', 'LST'],
      ['Competitions', 'TAPE'],
      ['Experience', 'SEAT'],
      ['Market maker', 'MM'],
      ['Chess', 'CHESS'],
      ['Orbit', 'ORB'],
      ['Contact', 'MAIL'],
    ]);
  });

  it('no watchlist symbol is also an app mnemonic, except where the app owns the word', () => {
    const symbols = new Set(watchlist.map((item) => item.sym));
    const shared = registry.filter((app) => symbols.has(app.mnemonic)).map((app) => app.mnemonic);
    expect(shared).toEqual(['CHESS']);
  });
});

describe('watchlist', () => {
  const shell = watchlist.map((item) => ({ sym: item.sym, projectId: item.project.id, last: item.last }));

  it('covers every project once', () => {
    expect(shell.map((row) => row.projectId).sort()).toEqual(site.projects.map((item) => item.id).sort());
  });

  it('is the same in the shell and in the Console', () => {
    expect(SYMBOLS.map(({ sym, projectId, last }) => ({ sym, projectId, last }))).toEqual(shell);
  });

  it('uses the same codes as Files and the Reader', () => {
    const cabinet = Object.fromEntries(instruments().map((item) => [item.project.id, item.symbol]));
    expect(cabinet).toEqual(Object.fromEntries(shell.map((row) => [row.projectId, row.sym])));
  });
});

describe('file tree', () => {
  it('has the same paths in Files and in the Console', () => {
    const cabinet = deskTree.flatMap((node) =>
      node.kind === 'file' ? [node.path] : node.children.map((file) => file.path),
    );
    expect([...filePaths(buildTree(site))].sort()).toEqual([...cabinet].sort());
  });
});
