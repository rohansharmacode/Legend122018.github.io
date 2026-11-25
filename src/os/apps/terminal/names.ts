/*
 * Names the Console uses that are not in the content model: the name and tag of each app,
 * read from the registry, and the project codes.
 * The facts behind each code stay in src/content/site.ts. Only the project id is kept here.
 */
import type { Project, Site } from '../../../content/site';
import { getApp, registry } from '../../registry';
import type { AppId } from '../../types';

export interface ConsoleApp {
  id: AppId;
  /** The name printed after "Opened". */
  name: string;
  /** Upper case tag, also accepted as a word. */
  mnemonic: string;
}

export const APPS: readonly ConsoleApp[] = registry.map((app) => ({
  id: app.id,
  name: app.title,
  mnemonic: app.mnemonic,
}));

export function appName(id: AppId): string {
  return getApp(id).title;
}

export interface WatchSymbol {
  sym: string;
  /** Id of the project in the content model. */
  projectId: string;
  /** Headline figure or status, in capitals. Each one repeats a fact from the content model. */
  last: string;
}

/** Order of the project list. */
export const SYMBOLS: readonly WatchSymbol[] = [
  { sym: 'ORBIT', projectId: 'orbit', last: '4/~200' },
  { sym: 'MMSIM', projectId: 'market-making-simulator', last: 'SHARPE 2.2' },
  { sym: 'CHESS', projectId: 'chess-engine', last: '4/500' },
  { sym: 'BCODE', projectId: 'battlecode-bot', last: '10/1310' },
  { sym: 'TIPS', projectId: 'tool-tip-detector', last: '113 FPS' },
  { sym: 'SHIFT', projectId: 'shift-plus', last: '23 TESTS' },
  { sym: 'PORT', projectId: 'model-portfolio', last: 'SHARPE 0.97' },
  { sym: 'MELR', projectId: 'melrose-research', last: '10-YEAR DCF' },
  { sym: 'BADM', projectId: 'badminton-scoreboard', last: 'CREST GOLD' },
  { sym: 'LAP', projectId: 'lap-sim-dashboard', last: 'LIVE' },
  { sym: 'F360', projectId: 'fusion-recreation', last: 'IN PROGRESS' },
  { sym: 'GECKO', projectId: 'gecko-shoe', last: 'PROTOTYPE' },
  { sym: 'PIEZO', projectId: 'energy-shoe', last: 'IN PROGRESS' },
  { sym: 'FEMTO', projectId: 'femto-lift', last: '250 KG' },
  { sym: 'CRYO', projectId: 'cryobrace', last: 'EPQ A*' },
];

export interface Instrument {
  sym: string;
  last: string;
  project: Project;
}

/** Every symbol joined to its project. A symbol with no project in the content is left out. */
export function listInstruments(content: Site): Instrument[] {
  const found: Instrument[] = [];
  for (const { sym, projectId, last } of SYMBOLS) {
    const project = content.projects.find((item) => item.id === projectId);
    if (project) {
      found.push({ sym, last, project });
    }
  }
  return found;
}

/** Find a project by its code. The match ignores case. */
export function findInstrument(content: Site, sym: string): Instrument | undefined {
  const wanted = sym.trim().toUpperCase();
  return listInstruments(content).find((item) => item.sym === wanted);
}
