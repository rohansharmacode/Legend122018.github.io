/*
 * Names the Console uses that are not in the content model:
 * the desk name of each app, its mnemonic, and the watchlist symbols.
 * The facts behind each symbol stay in src/content/site.ts. Only the project id is kept here.
 */
import type { Project, Site } from '../../../content/site';
import type { AppId } from '../../types';

export interface ConsoleApp {
  id: AppId;
  /** The name printed after "Opened". */
  name: string;
  /** Upper case code typed at the prompt. */
  mnemonic: string;
}

export const APPS: readonly ConsoleApp[] = [
  { id: 'home', name: 'Tear Sheet', mnemonic: 'TS' },
  { id: 'terminal', name: 'Console', mnemonic: 'CLI' },
  { id: 'files', name: 'Cabinet', mnemonic: 'CAB' },
  { id: 'viewer', name: 'Listing', mnemonic: 'LST' },
  { id: 'results', name: 'Tape', mnemonic: 'TAPE' },
  { id: 'orderbook', name: 'Market Maker', mnemonic: 'MM' },
  { id: 'chess', name: 'Chess', mnemonic: 'CHESS' },
  { id: 'orbit', name: 'Orbit', mnemonic: 'ORB' },
  { id: 'contact', name: 'Contact', mnemonic: 'MAIL' },
];

/** The Listing app needs a symbol, so it is opened with "LST SYM". */
export const LISTING_ID: AppId = 'viewer';
export const LISTING_MNEMONIC = 'LST';

export function appName(id: AppId): string {
  return APPS.find((app) => app.id === id)?.name ?? id;
}

export interface WatchSymbol {
  sym: string;
  /** Id of the project in the content model. */
  projectId: string;
  /** Headline figure or status, in capitals. Each one repeats a fact from the content model. */
  last: string;
}

/** Watchlist order. */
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

/** Find an instrument by symbol. The match ignores case. */
export function findInstrument(content: Site, sym: string): Instrument | undefined {
  const wanted = sym.trim().toUpperCase();
  return listInstruments(content).find((item) => item.sym === wanted);
}
