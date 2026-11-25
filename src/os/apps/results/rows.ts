/*
 * Rows for the Tape, built from the competitions in src/content/site.ts.
 * The order is the order in site.ts: newest first. Rank and field are shown as given.
 */
import { competitions, type Competition } from '../../../content/site';
import { beforeComma, upperFirst, withStop } from '../../shared/copy';

export interface TapeRow {
  id: string;
  date: string;
  /** Short event name: the part before the first comma. */
  event: string;
  /** The placing or status: the part before the first semicolon. */
  result: string;
  /** Sentences for the detail line: the full name, the rest of the result, what he did. */
  detail: string[];
}

function sentence(text: string): string {
  return withStop(upperFirst(text.trim()));
}

export function tapeRow(competition: Competition): TapeRow {
  const event = beforeComma(competition.name);
  const [result = competition.result, ...rest] = competition.result.split('; ');
  const detail: string[] = [];
  if (event !== competition.name) {
    detail.push(sentence(competition.name));
  }
  detail.push(...rest.map(sentence), competition.summary);
  return { id: competition.id, date: competition.date, event, result, detail };
}

export function tapeRows(): TapeRow[] {
  return competitions.map(tapeRow);
}
