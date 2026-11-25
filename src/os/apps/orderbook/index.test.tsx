import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { getProject } from '../../../content/site';
import { createMockOs, renderApp } from '../../testing';
import OrderBookApp from './index';

const project = getProject('market-making-simulator');
const HONESTY = 'Toy model running in your browser. The real simulator is in Python.';

describe('poster', () => {
  it('opens on the facts, the honesty label and one button, with no model yet', () => {
    renderApp(OrderBookApp);
    expect(project).toBeDefined();
    expect(screen.getByRole('heading', { name: 'Market maker' })).toBeInTheDocument();
    expect(screen.getByText(HONESTY)).toBeInTheDocument();
    expect(screen.getByText(project?.summary ?? '', { exact: false })).toBeInTheDocument();
    expect(screen.getByText(`Built with ${project?.builtWith.join(', ')}.`)).toBeInTheDocument();
    expect(screen.getByText(project?.result ?? '')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run toy model' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Step' })).not.toBeInTheDocument();
  });

  it('says what the toy leaves out and links to the real project', () => {
    const { os } = renderApp(OrderBookApp);
    expect(
      screen.getByText(
        'The real simulator also models latency, queue priority across 4 market makers and fees. This toy does not.',
      ),
    ).toBeInTheDocument();

    const link = screen.getByRole('link', { name: /GitHub/ });
    expect(link).toHaveAttribute('href', project?.link);
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');

    fireEvent.click(screen.getByRole('button', { name: 'Project details' }));
    expect(os.openApp).toHaveBeenCalledWith('viewer', { id: 'market-making-simulator' });
  });
});

describe('running the toy', () => {
  it('loads the panel on the button press and keeps the honesty label', async () => {
    renderApp(OrderBookApp, { os: createMockOs({ reducedMotion: true }) });
    fireEvent.click(screen.getByRole('button', { name: 'Run toy model' }));

    const run = await screen.findByRole('button', { name: 'Run' });
    expect(run).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Run toy model' })).not.toBeInTheDocument();
    expect(screen.getByText(HONESTY)).toBeInTheDocument();
    expect(screen.getByRole('table', { name: /MM marks the agent/ })).toBeInTheDocument();
    expect(screen.getByRole('log', { name: 'Fill log' })).toBeInTheDocument();

    // The real project's result line follows the toy, word for word from the content model.
    const real = screen.getByText('Real results.').parentElement;
    expect(real).toHaveTextContent(`Real results. ${project?.result}`);
  });

  it('starts running when motion is allowed', async () => {
    renderApp(OrderBookApp);
    fireEvent.click(screen.getByRole('button', { name: 'Run toy model' }));
    expect(await screen.findByRole('button', { name: 'Pause' })).toBeInTheDocument();
  });
});
