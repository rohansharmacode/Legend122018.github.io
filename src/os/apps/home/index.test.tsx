import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { featuredProjects, headlineResults, identity } from '../../../content/site';
import { getApp } from '../../registry';
import { renderApp } from '../../testing';
import { DEMO_LABELS } from '../../shared/copy';
import { watchlist } from '../../shared/instruments';
import { PROJECTS_ARGS } from '../../shared/words';
import HomeApp from './index';

function mockClipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Summary', () => {
  it('shows the name, the headline, a quiet hint and the four lead results', () => {
    renderApp(HomeApp);
    expect(screen.getByRole('heading', { name: getApp('home').title })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: identity.name })).toBeInTheDocument();
    expect(screen.getByText(identity.headline)).toBeInTheDocument();
    expect(screen.getByText('Open more sections from the labelled dock below.')).toBeInTheDocument();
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

  it('opens each featured project in its demo app, with the plain labels', () => {
    const { os } = renderApp(HomeApp);
    const demos = featuredProjects();
    expect(demos.map((project) => (project.app ? DEMO_LABELS[project.app] : ''))).toEqual([
      'Orbit sketch',
      'Market maker demo',
      'Chess demo',
    ]);
    for (const project of demos) {
      if (!project.app) {
        continue;
      }
      fireEvent.click(screen.getByRole('button', { name: DEMO_LABELS[project.app] }));
      expect(os.openApp).toHaveBeenLastCalledWith(project.app);
    }
    expect(os.openApp).toHaveBeenCalledTimes(demos.length);
  });

  it('holds Projects: every project with its code, a name button and the headline figure', () => {
    renderApp(HomeApp);
    const book = within(screen.getByRole('region', { name: 'Projects BOOK' }));
    const table = book.getByRole('table', {
      name: `${watchlist.length} projects. Select a name for details.`,
    });
    expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'Code',
      'Project',
      'Headline',
    ]);
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(watchlist.length);
    watchlist.forEach((item, index) => {
      const row = rows[index] as HTMLElement;
      expect(within(row).getByRole('button', { name: item.project.name })).toBeInTheDocument();
      expect(row).toHaveTextContent(item.sym);
      expect(row).toHaveTextContent(item.last);
    });
  });

  it('opens the Reader from a project name and from its row, once each', () => {
    const { os } = renderApp(HomeApp);
    const tips = watchlist.find((item) => item.sym === 'TIPS');
    fireEvent.click(screen.getByRole('button', { name: tips?.project.name ?? '' }));
    expect(os.openApp).toHaveBeenCalledTimes(1);
    expect(os.openApp).toHaveBeenLastCalledWith('viewer', { sym: 'TIPS' });
    fireEvent.click(screen.getByText('FEMTO'));
    expect(os.openApp).toHaveBeenCalledTimes(2);
    expect(os.openApp).toHaveBeenLastCalledWith('viewer', { sym: 'FEMTO' });
  });

  it('has no Plain view button: that lives in the top bar', () => {
    renderApp(HomeApp);
    expect(screen.queryByRole('button', { name: 'Plain view' })).toBeNull();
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

  it('shows the address as text and copies it, then reads Copied for 3 seconds', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    mockClipboard(writeText);
    vi.useFakeTimers();
    renderApp(HomeApp);
    expect(screen.getByText(identity.email)).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy address' }));
    });
    expect(writeText).toHaveBeenCalledWith(identity.email);
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Address copied.');
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByRole('button', { name: 'Copy address' })).toBeInTheDocument();
  });

  it('says how to copy by hand when the clipboard fails', async () => {
    mockClipboard(() => Promise.reject(new Error('blocked')));
    renderApp(HomeApp);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy address' }));
    });
    expect(screen.getByText('Copy failed. Select the address above.')).toBeInTheDocument();
  });

  it('puts focus on the Projects heading when opened for projects', () => {
    vi.useFakeTimers();
    renderApp(HomeApp, { args: PROJECTS_ARGS });
    act(() => {
      vi.runAllTimers();
    });
    expect(screen.getByRole('heading', { name: 'Projects BOOK' })).toHaveFocus();
  });
});
