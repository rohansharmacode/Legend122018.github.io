/*
 * Turns the Orbit entry of the content model into the lines the Orbit window shows.
 *
 * Every figure and every fact comes from src/content/site.ts.
 * Three pieces of wording are fixed here, because design spec 4.8 fixes them and they are
 * labels, not facts: the block names "Roles feed" and "Tracker", the Tracker line, and the
 * noun "applications" in the agents line.
 *
 * When a sentence in site.ts changes shape:
 *   - the feed callout shows the feed sentence as written,
 *   - a callout with nothing to say is left out, so no empty block is drawn,
 *   - the agents callout is left out, because the window already shows the full summary.
 */
import type { Project } from '../../../content/site';

export interface Callout {
  /** Short name of the block, for example "Roles feed". */
  title?: string;
  text: string;
}

export interface OrbitSketch {
  /** What the app is, in the content model's words. */
  summary: string;
  /** One callout per numbered block in the phone sketch, in order. None has empty text. */
  callouts: Callout[];
  /** The competition placing. */
  placing: string;
  builtWith: string;
  /** Where the app stands now. */
  status: string;
  link?: string;
}

/** Split text into sentences. A full stop inside a word, as in "Next.js", does not split. */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=\.)\s+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "The roles feed pulls A and found B." becomes "Pulls A. Found B." */
export function feedText(sentence: string | undefined): string {
  if (!sentence) {
    return '';
  }
  const match = /\bpulls (.+?) and found (.+?)\.?$/.exec(sentence);
  return match ? `Pulls ${match[1]}. Found ${match[2]}.` : sentence;
}

/**
 * "... runs six Claude agents that draft and fact-check them." becomes one short sentence.
 * Gives empty text when the summary has another shape.
 */
export function agentsText(summary: string): string {
  const match = /(\w+ Claude agents) that (.+?) them\.?$/.exec(summary);
  return match ? capitalise(`${match[1]} ${match[2]} applications.`) : '';
}

/** The accessible name of the phone picture. It states the number of blocks drawn. */
export function phoneLabel(blocks: number): string {
  return blocks === 1
    ? 'Sketch of a phone with 1 empty block, numbered 1.'
    : `Sketch of a phone with ${blocks} empty blocks, numbered 1 to ${blocks}.`;
}

export function orbitSketch(project: Project): OrbitSketch {
  const parts = splitSentences(project.result);
  const feed = parts.find((part) => /\bfeed\b/i.test(part));
  const rest = parts.filter((part) => part !== feed);

  const callouts: Callout[] = [
    { title: 'Roles feed', text: feedText(feed) },
    { title: 'Tracker', text: 'Follows each application.' },
    { text: agentsText(project.summary) },
  ];

  const sketch: OrbitSketch = {
    summary: project.summary,
    callouts: callouts.filter((callout) => callout.text.length > 0),
    placing: rest[0] ?? '',
    builtWith: project.builtWith.length > 0 ? `Built with ${project.builtWith.join(', ')}.` : '',
    status: rest.slice(1).join(' '),
  };
  if (project.link) {
    sketch.link = project.link;
  }
  return sketch;
}
