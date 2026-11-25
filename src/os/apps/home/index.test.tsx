import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { featuredProjects, headlineResults, identity } from '../../../content/site';
import { getApp } from '../../registry';
import { renderApp } from '../../testing';
import { DEMO_NAMES } from '../../shared/copy';
import HomeApp from './index';

describe('Tear Sheet', () => {
  it('shows the name, the headline and the four lead results', () => {
    renderApp(HomeApp);
    expect(screen.getByRole('heading', { name: getApp('home').title })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: identity.name })).toBeInTheDocument();
    expect(screen.getByText(identity.headline)).toBeInTheDocument();
    const results = within(screen.getByRole('list', { name: 'Results' }));
    expect(results.getAllByRole('listitem')).toHaveLength(headlineResults.length);
    for (const result of headlineResults) {
      expect(results.getByText(result.sentence)).toBeInTheDocument();
    }
  });

  it('keeps the result cells as static text', () => {
    renderApp(HomeApp);
    const results = within(screen.getByRole('list', { name: 'Results' }));
    expect(results.queryByRole('button')).toBeNull();
    expect(results.queryByRole('link')).toBeNull();
  });

  it('opens each featured project in its demo app', () => {
    const { os } = renderApp(HomeApp);
    const demos = featuredProjects();
    expect(demos.length).toBeGreaterThan(0);
    for (const project of demos) {
      expect(project.app).toBeDefined();
      if (!project.app) {
        continue;
      }
      fireEvent.click(screen.getByRole('button', { name: `Open ${DEMO_NAMES[project.app]}` }));
      expect(os.openApp).toHaveBeenLastCalledWith(project.app);
    }
    expect(os.openApp).toHaveBeenCalledTimes(demos.length);
  });

  it('switches to the plain view', () => {
    const { os } = renderApp(HomeApp);
    fireEvent.click(screen.getByRole('button', { name: 'Plain view' }));
    expect(os.setView).toHaveBeenCalledWith('plain');
  });

  it('links to email, GitHub and LinkedIn, and to no other site', () => {
    renderApp(HomeApp);
    const links = within(screen.getByRole('list', { name: 'Links' })).getAllByRole('link');
    expect(links.map((link) => link.textContent?.split(' (')[0])).toEqual([
      'Email',
      'GitHub',
      'LinkedIn',
    ]);
    expect(links[0]).toHaveAttribute('href', `mailto:${identity.email}`);
    for (const link of links.slice(1)) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link.getAttribute('rel')).toContain('noopener');
    }
    for (const link of screen.getAllByRole('link')) {
      expect(link.getAttribute('href')).not.toMatch(/x\.com|twitter\.com/);
    }
  });
});
