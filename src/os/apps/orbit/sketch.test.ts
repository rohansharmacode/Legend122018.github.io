/*
 * This file is the one place that pins the wording of design spec 4.8 against the real
 * content model. When the Orbit entry in site.ts changes, the sentences below must be
 * checked against the spec and changed with it.
 */
import { describe, expect, it } from 'vitest';
import { getProject, type Project } from '../../../content/site';
import { agentsText, feedText, orbitSketch, phoneLabel, splitSentences } from './sketch';

function orbit(): Project {
  const project = getProject('orbit');
  if (!project) {
    throw new Error('The content model has no project with the id "orbit".');
  }
  return project;
}

/** Whole numbers in a text, for example "4th of about 200" gives ["4", "200"]. */
function figures(text: string): string[] {
  return text.match(/\d[\d,]*/g) ?? [];
}

describe('splitSentences', () => {
  it('splits on a full stop that ends a sentence', () => {
    expect(splitSentences('One. Two words. Three.')).toEqual(['One.', 'Two words.', 'Three.']);
  });

  it('keeps a full stop inside a word', () => {
    expect(splitSentences('Built with Next.js. Live.')).toEqual(['Built with Next.js.', 'Live.']);
  });

  it('returns nothing for empty text', () => {
    expect(splitSentences('  ')).toEqual([]);
  });
});

describe('feedText', () => {
  it('rewrites the feed sentence as two short sentences', () => {
    expect(feedText('The feed pulls 3 lists and found 2 roles from 1 firm.')).toBe(
      'Pulls 3 lists. Found 2 roles from 1 firm.',
    );
  });

  it('falls back to the sentence as written when the shape is new', () => {
    expect(feedText('The feed reads many lists.')).toBe('The feed reads many lists.');
  });

  it('gives empty text when there is no feed sentence', () => {
    expect(feedText(undefined)).toBe('');
  });
});

describe('agentsText', () => {
  it('makes one sentence about the agents', () => {
    expect(agentsText('An app that runs two Claude agents that check them.')).toBe(
      'Two Claude agents check applications.',
    );
  });

  it('gives empty text when the shape is new', () => {
    expect(agentsText('An app with helpers.')).toBe('');
  });
});

describe('phoneLabel', () => {
  it('states the number of blocks', () => {
    expect(phoneLabel(3)).toBe('Sketch of a phone with 3 empty blocks, numbered 1 to 3.');
  });

  it('reads correctly for one block', () => {
    expect(phoneLabel(1)).toBe('Sketch of a phone with 1 empty block, numbered 1.');
  });
});

describe('orbitSketch with the real content model', () => {
  const sketch = orbitSketch(orbit());

  it('gives the three callouts of the design spec, in order', () => {
    expect(sketch.callouts).toEqual([
      {
        title: 'Roles feed',
        text: 'Pulls 338 employer sources. Found 110 UK spring weeks from 65 firms.',
      },
      { title: 'Tracker', text: 'Follows each application.' },
      { text: 'Six Claude agents draft and fact-check applications.' },
    ]);
  });

  it('gives the placing, the tools and the status', () => {
    expect(sketch.placing).toBe('4th of about 200 at Accel AI Innovate.');
    expect(sketch.builtWith).toBe('Built with SwiftUI, Supabase, Claude API, Next.js.');
    expect(sketch.status).toBe('In development for the App Store.');
  });

  it('takes the summary and the link from the content model unchanged', () => {
    expect(sketch.summary).toBe(orbit().summary);
    expect(sketch.link).toBe(orbit().link);
  });

  it('shows only whole figures that the content model has', () => {
    const known = new Set(figures(`${orbit().summary} ${orbit().result}`));
    const shown = figures(
      [...sketch.callouts.map((callout) => callout.text), sketch.placing, sketch.status].join(' '),
    );
    expect(shown.length).toBeGreaterThan(0);
    for (const figure of shown) {
      expect(known.has(figure), `figure ${figure}`).toBe(true);
    }
  });
});

describe('orbitSketch with other shapes', () => {
  const plain: Project = {
    id: 'x',
    name: 'X',
    summary: 'A small app.',
    builtWith: [],
    result: 'In progress.',
    featured: false,
  };

  it('copes with a result of one sentence and no link', () => {
    const sketch = orbitSketch(plain);
    expect(sketch.placing).toBe('In progress.');
    expect(sketch.status).toBe('');
    expect(sketch.builtWith).toBe('');
    expect(sketch.link).toBeUndefined();
  });

  it('leaves out the feed callout when no sentence names the feed', () => {
    const sketch = orbitSketch({
      ...plain,
      summary: 'An app that runs two Claude agents that check them.',
    });
    expect(sketch.callouts).toEqual([
      { title: 'Tracker', text: 'Follows each application.' },
      { text: 'Two Claude agents check applications.' },
    ]);
  });

  it('leaves out the agents callout and does not repeat the summary', () => {
    const sketch = orbitSketch({ ...plain, result: 'Placed well. The feed reads many lists.' });
    expect(sketch.callouts).toEqual([
      { title: 'Roles feed', text: 'The feed reads many lists.' },
      { title: 'Tracker', text: 'Follows each application.' },
    ]);
    for (const callout of sketch.callouts) {
      expect(callout.text).not.toContain(sketch.summary);
    }
  });

  it('gives no callout with empty text', () => {
    const sketch = orbitSketch(plain);
    expect(sketch.callouts).toEqual([{ title: 'Tracker', text: 'Follows each application.' }]);
  });
});
