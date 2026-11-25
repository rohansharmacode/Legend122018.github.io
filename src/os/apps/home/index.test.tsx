import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { featuredProjects, headlineResults, identity } from '../../../content/site';
import { getApp } from '../../registry';
import { renderApp } from '../../testing';
import { DEMO_NAMES } from '../../shared/copy';
import { watchlist } from '../../shared/instruments';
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

  it('holds the Book: every project with its symbol and headline figure', () => {
    renderApp(HomeApp);
    const book = within(screen.getByRole('region', { name: 'Book' }));
    expect(book.getByRole('heading', { name: 'Book' })).toBeInTheDocument();
    const table = book.getByRole('table', { name: 'Watchlist: projects and their headline figure' });
    expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'Sym',
      'Instrument',
      'Last',
    ]);
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(watchlist.length);
    watchlist.forEach((item, index) => {
      const row = rows[index] as HTMLElement;
      expect(within(row).getByRole('button', { name: `${item.sym}, ${item.project.name}: open Listing` })).toBeInTheDocument();
      expect(row).toHaveTextContent(item.project.name);
      expect(row).toHaveTextContent(item.last);
    });
  });

  it('opens the Listing from a Book symbol and from its row, once each', () => {
    const { os } = renderApp(HomeApp);
    const book = within(screen.getByRole('region', { name: 'Book' }));
    fireEvent.click(book.getByRole('button', { name: /^TIPS/ }));
    expect(os.openApp).toHaveBeenCalledTimes(1);
    expect(os.openApp).toHaveBeenLastCalledWith('viewer', { sym: 'TIPS' });
    const femto = watchlist.find((item) => item.sym === 'FEMTO');
    fireEvent.click(book.getByText(femto?.project.name ?? ''));
    expect(os.openApp).toHaveBeenCalledTimes(2);
    expect(os.openApp).toHaveBeenLastCalledWith('viewer', { sym: 'FEMTO' });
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
