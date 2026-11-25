import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { getProject, identity, projects } from '../../../content/site';
import { getApp } from '../../registry';
import { renderApp } from '../../testing';
import ViewerApp from './index';
import { ADVICE_NOTE, NO_ARGUMENT, NO_INSTRUMENT } from './resolve';

const appTitle = getApp('viewer').title;

describe('Listing: an instrument', () => {
  it('shows the symbol, the name and the summary fields, and sets the window title', () => {
    const project = getProject('market-making-simulator');
    const { os, windowId } = renderApp(ViewerApp, { args: { sym: 'MMSIM' } });
    expect(screen.getByRole('heading', { name: appTitle })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: `MMSIM ${project?.name}` })).toBeInTheDocument();
    const panel = within(screen.getByRole('tabpanel', { name: 'Summary' }));
    expect(panel.getByText('What it is')).toBeInTheDocument();
    expect(panel.getByText(project?.summary ?? '')).toBeInTheDocument();
    expect(panel.getByText('Built with')).toBeInTheDocument();
    expect(panel.getByText(project?.builtWith.join(', ') ?? '')).toBeInTheDocument();
    expect(panel.getByText('Status')).toBeInTheDocument();
    expect(panel.getByText(project?.result ?? '')).toBeInTheDocument();
    expect(os.setTitle).toHaveBeenLastCalledWith(windowId, `${appTitle}: MMSIM`);
  });

  it('has a tablist with three tabs, one selected, each tied to its panel', () => {
    renderApp(ViewerApp, { args: { sym: 'MMSIM' } });
    const tabs = within(screen.getByRole('tablist')).getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Summary', 'Figures', 'Links']);
    expect(tabs.map((tab) => tab.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
    expect(tabs.map((tab) => tab.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);
    for (const tab of tabs) {
      const panel = document.getElementById(tab.getAttribute('aria-controls') ?? '');
      expect(panel).toHaveAttribute('role', 'tabpanel');
      expect(panel).toHaveAttribute('aria-labelledby', tab.id);
    }
    // Only the selected panel is shown.
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1);
  });

  it('switches tabs with Left and Right, and wraps', () => {
    renderApp(ViewerApp, { args: { sym: 'MMSIM' } });
    const [summary, figures, links] = screen.getAllByRole('tab');
    summary?.focus();
    fireEvent.keyDown(summary as HTMLElement, { key: 'ArrowRight' });
    expect(figures).toHaveAttribute('aria-selected', 'true');
    expect(figures).toHaveFocus();
    expect(screen.getByRole('tabpanel', { name: 'Figures' })).toBeInTheDocument();
    fireEvent.keyDown(figures as HTMLElement, { key: 'ArrowRight' });
    fireEvent.keyDown(links as HTMLElement, { key: 'ArrowRight' });
    expect(summary).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(summary as HTMLElement, { key: 'ArrowLeft' });
    expect(links).toHaveAttribute('aria-selected', 'true');
    expect(links).toHaveFocus();
  });

  it('opens the demo app for a project that has one', () => {
    const { os } = renderApp(ViewerApp, { args: { id: 'chess-engine' } });
    fireEvent.click(screen.getByRole('button', { name: 'Open Chess' }));
    expect(os.openApp).toHaveBeenCalledWith('chess');
  });

  it('shows the public link, in a new tab, on the Links tab', () => {
    const project = getProject('chess-engine');
    renderApp(ViewerApp, { args: { id: 'chess-engine' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Links' }));
    const link = within(screen.getByRole('tabpanel', { name: 'Links' })).getByRole('link');
    expect(link).toHaveAttribute('href', project?.link);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('says "No public link." and shows no link or demo button when there is neither', () => {
    const plain = projects.filter((project) => !project.link && !project.app);
    expect(plain.length).toBeGreaterThan(0);
    for (const project of plain) {
      const { unmount } = renderApp(ViewerApp, { args: { id: project.id } });
      fireEvent.click(screen.getByRole('tab', { name: 'Links' }));
      expect(screen.getByText('No public link.')).toBeInTheDocument();
      expect(screen.queryByRole('link')).toBeNull();
      expect(screen.queryByRole('button', { name: /^Open / })).toBeNull();
      unmount();
    }
  });

  it('ends the Melrose page with the advice note, once', () => {
    renderApp(ViewerApp, { args: { sym: 'MELR' } });
    expect(screen.getAllByText(ADVICE_NOTE)).toHaveLength(1);
    expect(screen.getByText(ADVICE_NOTE)).toHaveClass('viewer-note');
  });

  it('goes back to the first tab when another instrument is shown in the same window', () => {
    const { rerender, os, windowId } = renderApp(ViewerApp, { args: { sym: 'MMSIM' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Figures' }));
    rerender(<ViewerApp windowId={windowId} os={os} args={{ sym: 'ORBIT' }} />);
    expect(screen.getByRole('tab', { name: 'Summary' })).toHaveAttribute('aria-selected', 'true');
    expect(os.setTitle).toHaveBeenLastCalledWith(windowId, `${appTitle}: ORBIT`);
  });
});

describe('Listing: a text file', () => {
  it('shows one plain pane without tabs', () => {
    const { os, windowId } = renderApp(ViewerApp, { args: { path: 'tearsheet.txt' } });
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.getByRole('heading', { name: 'tearsheet.txt' })).toBeInTheDocument();
    expect(screen.getByText(new RegExp(identity.name))).toBeInTheDocument();
    expect(os.setTitle).toHaveBeenLastCalledWith(windowId, `${appTitle}: tearsheet.txt`);
  });
});

describe('Listing: nothing to show', () => {
  it('reports an unknown symbol', () => {
    renderApp(ViewerApp, { args: { sym: 'XYZ' } });
    expect(screen.getByText(NO_INSTRUMENT)).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).toBeNull();
  });

  it('shows untrusted input as text only', () => {
    const { container } = renderApp(ViewerApp, { args: { path: '<img src=x onerror=alert(1)>' } });
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText(/No file at/)).toBeInTheDocument();
  });

  it('asks for a symbol when opened without arguments', () => {
    const { os, windowId } = renderApp(ViewerApp);
    expect(screen.getByText(NO_ARGUMENT)).toBeInTheDocument();
    expect(os.setTitle).toHaveBeenLastCalledWith(windowId, appTitle);
  });
});
