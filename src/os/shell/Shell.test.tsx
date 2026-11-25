import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Shell } from './Shell';

afterEach(() => {
  window.location.hash = '';
});

describe('stub shell', () => {
  it('opens the Home window on start', async () => {
    render(<Shell setView={vi.fn()} />);
    const home = await screen.findByRole('dialog', { name: 'Home' });
    expect(home).toBeInTheDocument();
    expect(await screen.findByText('Rohan Sharma', { selector: 'p' })).toBeInTheDocument();
  });

  it('opens an app from the bar and closes it again', async () => {
    const user = userEvent.setup();
    render(<Shell setView={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Chess' }));
    const chess = await screen.findByRole('dialog', { name: 'Chess' });
    expect(chess).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Close Chess' }));
    expect(screen.queryByRole('dialog', { name: 'Chess' })).not.toBeInTheDocument();
  });

  it('opens the app named in a deep link', async () => {
    window.location.hash = '#/app/orbit';
    render(<Shell setView={vi.fn()} />);
    expect(await screen.findByRole('dialog', { name: 'Orbit' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Home' })).not.toBeInTheDocument();
  });

  it('asks for the plain view', async () => {
    const user = userEvent.setup();
    const setView = vi.fn();
    render(<Shell setView={setView} />);
    await user.click(screen.getByRole('button', { name: 'Plain view' }));
    expect(setView).toHaveBeenCalledWith('plain');
  });
});
