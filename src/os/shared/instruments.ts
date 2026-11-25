/*
 * The watchlist: one short symbol and one headline figure for each project.
 * Names and facts come from the content model. The symbols are desk labels, not facts.
 * Each "last" label repeats words that are already in the project's text in site.ts.
 * instruments.test.ts fails if a label drifts away from that text.
 */
import { getProject, type Project } from '../../content/site';

interface Row {
  sym: string;
  projectId: string;
  last: string;
}

const ROWS: readonly Row[] = [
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

/** Rows whose project is missing from the content model are left out. */
export const watchlist: readonly Instrument[] = ROWS.flatMap((row) => {
  const project = getProject(row.projectId);
  return project ? [{ sym: row.sym, last: row.last, project }] : [];
});

/** Find an instrument by its symbol. The match ignores case. */
export function findInstrument(sym: string): Instrument | undefined {
  const wanted = sym.trim().toUpperCase();
  return watchlist.find((item) => item.sym === wanted);
}
