/*
 * Checks that the window shows what sketch.ts gives it. The lines come from the content model
 * through orbitSketch, so a content edit does not break these tests.
 * sketch.test.ts pins the wording itself.
 */
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { getProject } from '../../../content/site';
import { renderApp } from '../../testing';
import OrbitApp from './index';
import { orbitSketch, phoneLabel, type OrbitSketch } from './sketch';

function expected(): OrbitSketch {
  const project = getProject('orbit');
  if (!project) {
    throw new Error('The content model has no project with the id "orbit".');
  }
  return orbitSketch(project);
}

describe('Orbit app', () => {
  it('says first that the picture is a sketch', () => {
    const { container } = renderApp(OrbitApp);
    expect(container.querySelector('p')).toHaveTextContent('Labelled sketch, not a screenshot.');
  });

  it('draws one empty numbered block per callout', () => {
    const { callouts } = expected();
    renderApp(OrbitApp);
    const phone = screen.getByRole('img', { name: phoneLabel(callouts.length) });
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(callouts.length).toBeGreaterThan(0);
    expect(items).toHaveLength(callouts.length);
    expect(phone.textContent).toBe(callouts.map((_callout, index) => index + 1).join(''));
  });

  it('lists the callouts in order before the link', () => {
    const { callouts } = expected();
    const { container } = renderApp(OrbitApp);
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    callouts.forEach((callout, index) => {
      const line = callout.title ? `${callout.title}. ${callout.text}` : callout.text;
      expect(items[index]?.textContent).toBe(line);
    });

    const link = screen.getByRole('link', { name: /open orbit site/i });
    const list = container.querySelector('ol');
    expect(list).not.toBeNull();
    expect(
      list!.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('shows the summary, the placing, the tools and the status', () => {
    const sketch = expected();
    renderApp(OrbitApp);
    for (const line of [sketch.summary, sketch.placing, sketch.builtWith, sketch.status]) {
      expect(line).not.toBe('');
      expect(screen.getByText(line)).toBeInTheDocument();
    }
  });

  it('links to the Orbit site from the content model, in a new tab', () => {
    renderApp(OrbitApp);
    const link = screen.getByRole('link', { name: /open orbit site/i });
    expect(link).toHaveAttribute('href', getProject('orbit')?.link);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
    expect(link).toHaveAccessibleName('Open Orbit site (opens in a new tab)');
  });

  it('has one state: no buttons, tabs or inputs', () => {
    renderApp(OrbitApp);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
  });

  it('does not call the shell', () => {
    const { os } = renderApp(OrbitApp);
    expect(os.openApp).not.toHaveBeenCalled();
    expect(os.setTitle).not.toHaveBeenCalled();
  });
});
