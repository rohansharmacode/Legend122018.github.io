import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { getProject } from '../../../content/site';
import { createMockOs, renderApp } from '../../testing';
import { TEXT } from './copy';
import ChessApp from './index';

/** jsdom has no Worker, so the engine runs on the main thread here. Give it room. */
const SLOW = { timeout: 5_000 };

async function runDemo(options: Parameters<typeof renderApp>[1] = {}) {
  const user = userEvent.setup();
  const rendered = renderApp(ChessApp, options);
  await user.click(screen.getByRole('button', { name: TEXT.run }));
  const board = await screen.findByRole('grid', { name: 'Chess board' }, SLOW);
  return { user, board, ...rendered };
}

function cell(board: HTMLElement, name: string | RegExp): HTMLElement {
  return within(board).getByRole('gridcell', { name });
}

function moveItems(): string[] {
  return screen.queryAllByRole('listitem').map((item) => item.textContent?.trim() ?? '');
}

describe('Chess poster', () => {
  it('opens on the poster with the honesty label and no running game', () => {
    renderApp(ChessApp);
    expect(screen.getByRole('heading', { name: 'Chess' })).toBeInTheDocument();
    expect(screen.getByText(TEXT.demoLabel)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run browser demo' })).toBeInTheDocument();
    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pause' })).not.toBeInTheDocument();
  });

  it('shows the facts of the real engine from the content model, and its link', () => {
    const project = getProject('chess-engine');
    renderApp(ChessApp);
    const facts = screen.getByText(/^Real engine:/);
    expect(facts).toHaveTextContent(project?.result ?? 'missing');
    expect(facts).toHaveTextContent(`Built with ${project?.builtWith.join(', ')}.`);
    expect(screen.getByRole('link', { name: /GitHub/ })).toHaveAttribute('href', project?.link);
  });

  it('opens the project details of the real engine', async () => {
    const user = userEvent.setup();
    const { os } = renderApp(ChessApp);
    await user.click(screen.getByRole('button', { name: 'Project details' }));
    expect(os.openApp).toHaveBeenCalledWith('viewer', { sym: 'CHESS' });
  });

  it('claims no rating and no recorded games', async () => {
    const { container } = await runDemo();
    expect(container.textContent).not.toMatch(/elo|rating|recorded/i);
  });
});

describe('Chess demo', () => {
  it('starts with the engine playing both sides, and moves focus to Pause', async () => {
    const { board, os } = await runDemo();
    expect(within(board).getAllByRole('gridcell')).toHaveLength(64);
    expect(screen.getByRole('button', { name: 'Watch' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('White: engine. Black: engine.')).toBeInTheDocument();
    expect(screen.getByText('Watching.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pause' })).toHaveFocus();
    expect(os.announce).toHaveBeenCalledWith('Watching. White: engine. Black: engine.');
    expect(screen.getByText(TEXT.demoLabel)).toBeInTheDocument();
  });

  it('gives every square an accessible name', async () => {
    const { board } = await runDemo();
    expect(cell(board, 'e2, white pawn')).toBeInTheDocument();
    expect(cell(board, 'd8, black queen')).toBeInTheDocument();
    expect(cell(board, 'e4, empty')).toBeInTheDocument();
    expect(within(board).getAllByRole('gridcell')[0]).toHaveAccessibleName('a8, black rook');
  });

  it('shows the evaluation bar with a text twin', async () => {
    await runDemo();
    const label = screen.getByText(/^Demo engine evaluation, in pawns\./);
    expect(label).toHaveTextContent('Demo engine evaluation, in pawns. 0.0, Level');
  });

  it('plays a move with the keyboard and the engine answers', async () => {
    const { user, board, os } = await runDemo();
    await user.click(screen.getByRole('button', { name: 'Play White' }));
    expect(screen.getByText('White: you. Black: engine.')).toBeInTheDocument();
    expect(screen.getByText('Your move.')).toBeInTheDocument();

    cell(board, 'e2, white pawn').focus();
    await user.keyboard('{Enter}');
    expect(cell(board, 'e2, white pawn')).toHaveAttribute('aria-selected', 'true');
    expect(os.announce).toHaveBeenCalledWith('Picked up white pawn on e2.');
    expect(cell(board, 'e4, empty, legal move')).toBeInTheDocument();

    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(cell(board, 'e4, empty, legal move')).toHaveFocus();
    await user.keyboard(' ');

    expect(cell(board, 'e4, white pawn')).toBeInTheDocument();
    expect(cell(board, 'e2, empty')).toBeInTheDocument();
    expect(os.announce).toHaveBeenCalledWith('White pawn e2 to e4.');
    expect(moveItems()[0]).toMatch(/^e4/);

    await waitFor(() => expect(moveItems()[0]).toMatch(/^e4\s+\S+/), SLOW);
    expect(screen.getByText('Your move.')).toBeInTheDocument();
    const spoken = os.announce.mock.calls.map(([message]) => message);
    expect(spoken.some((message) => message.startsWith('Black '))).toBe(true);
  });

  it('cancels a pick with Esc', async () => {
    const { user, board, os } = await runDemo();
    await user.click(screen.getByRole('button', { name: 'Play White' }));
    cell(board, 'g1, white knight').focus();
    await user.keyboard('{Enter}');
    expect(cell(board, 'g1, white knight')).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Escape}');
    expect(cell(board, 'g1, white knight')).toHaveAttribute('aria-selected', 'false');
    expect(os.announce).toHaveBeenCalledWith('Put back.');
  });

  it('plays a move with clicks, and refuses an illegal drop', async () => {
    const { user, board, os } = await runDemo();
    await user.click(screen.getByRole('button', { name: 'Play White' }));
    await user.click(cell(board, 'g1, white knight'));
    await user.click(cell(board, 'g5, empty'));
    expect(os.announce).toHaveBeenCalledWith('That move is not legal.');
    expect(moveItems()).toEqual([]);
    await user.click(cell(board, 'f3, empty, legal move'));
    expect(cell(board, 'f3, white knight')).toBeInTheDocument();
    expect(moveItems()[0]).toMatch(/^Nf3/);
  });

  it('takes a typed move and rejects one that is not legal', async () => {
    const { user } = await runDemo();
    await user.click(screen.getByRole('button', { name: 'Play White' }));
    const field = screen.getByRole('textbox', { name: 'Move' });

    await user.type(field, 'Ke2{Enter}');
    expect(screen.getByText('That move is not legal.')).toBeInTheDocument();
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(moveItems()).toEqual([]);

    await user.clear(field);
    await user.type(field, 'Nf3');
    await user.click(screen.getByRole('button', { name: 'Play' }));
    expect(screen.queryByText('That move is not legal.')).not.toBeInTheDocument();
    expect(moveItems()[0]).toMatch(/^Nf3/);
    expect(field).toHaveValue('');
  });

  it('keeps the board and the Move field read-only while the engine plays both sides', async () => {
    const { user, board, os } = await runDemo();
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    const field = screen.getByRole('textbox', { name: 'Move' });
    expect(field).toHaveAttribute('readonly');
    expect(screen.getByRole('button', { name: 'Play' })).toHaveAttribute('aria-disabled', 'true');
    await user.type(field, 'e4{Enter}');
    expect(field).toHaveValue('');
    expect(moveItems()).toEqual([]);
    await user.click(cell(board, 'e2, white pawn'));
    expect(cell(board, 'e2, white pawn')).toHaveAttribute('aria-selected', 'false');
    expect(os.announce).toHaveBeenCalledWith(TEXT.watchHint);
  });

  it('keeps keyboard focus on a control that stops being usable', async () => {
    const { user } = await runDemo();
    await user.click(screen.getByRole('button', { name: 'Play White' }));
    const field = screen.getByRole('textbox', { name: 'Move' });
    const play = screen.getByRole('button', { name: 'Play' });

    // The field goes read-only while the engine answers. Focus must not fall to the page.
    await user.type(field, 'e4{Enter}');
    expect(moveItems()).toHaveLength(1);
    expect(field).toHaveAttribute('readonly');
    expect(field).toHaveFocus();
    await waitFor(() => expect(field).not.toHaveAttribute('readonly'), SLOW);
    expect(field).toHaveFocus();

    await user.type(field, 'Nf3');
    await user.click(play);
    expect(play).toHaveAttribute('aria-disabled', 'true');
    expect(play).not.toBeDisabled();
    expect(play).toHaveFocus();
    await waitFor(() => expect(play).toHaveAttribute('aria-disabled', 'false'), SLOW);

    const step = screen.getByRole('button', { name: 'Step' });
    const before = moveItems().join(' ');
    await user.click(step);
    // The stepped move may already have landed, so the test does not look for the busy state.
    expect(step).not.toBeDisabled();
    expect(step).toHaveFocus();
    await waitFor(() => expect(moveItems().join(' ')).not.toBe(before), SLOW);
    expect(step).toHaveFocus();
  });

  it('pauses when the browser window loses focus', async () => {
    await runDemo();
    const pause = screen.getByRole('button', { name: 'Pause' });
    expect(pause).toHaveAttribute('aria-pressed', 'false');
    fireEvent.blur(window);
    expect(pause).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Paused.')).toBeInTheDocument();
  });

  it('pauses when focus leaves the app for another control', async () => {
    const { user, os } = await runDemo();
    const outside = document.createElement('button');
    document.body.append(outside);
    await user.click(outside);
    expect(screen.getByRole('button', { name: 'Pause' })).toHaveAttribute('aria-pressed', 'true');
    expect(os.announce).toHaveBeenCalledWith('Chess paused.');
    outside.remove();
  });

  it('does not pause a game the visitor is playing when the window loses focus', async () => {
    const { user } = await runDemo();
    await user.click(screen.getByRole('button', { name: 'Play White' }));
    fireEvent.blur(window);
    expect(screen.getByRole('button', { name: 'Pause' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('steps one engine move at a time while paused', async () => {
    const { user } = await runDemo();
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    expect(moveItems()).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Step' }));
    await waitFor(() => expect(moveItems()).toHaveLength(1), SLOW);
    expect(screen.getByRole('button', { name: 'Pause' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Paused.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Step' }));
    await waitFor(() => expect(moveItems()[0]).toMatch(/^\S+\s+\S+/), SLOW);
  });

  it('plays by itself in watch mode and announces each move', async () => {
    const { os } = await runDemo();
    await waitFor(() => expect(moveItems()).toHaveLength(1), SLOW);
    const spoken = os.announce.mock.calls.map(([message]) => message);
    expect(spoken.some((message) => /^White \w+ [a-h][1-8] to [a-h][1-8]\.$/.test(message))).toBe(true);
  });

  it('flips the board', async () => {
    const { user, board } = await runDemo();
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    await user.click(screen.getByRole('button', { name: 'Flip' }));
    expect(within(board).getAllByRole('gridcell')[0]).toHaveAccessibleName('h1, white rook');
    cell(board, 'e2, white pawn').focus();
    await user.keyboard('{ArrowUp}');
    expect(cell(board, 'e1, white king')).toHaveFocus();
  });

  it('sits the visitor behind the black pieces after Play Black', async () => {
    const { user, board } = await runDemo();
    await user.click(screen.getByRole('button', { name: 'Play Black' }));
    expect(within(board).getAllByRole('gridcell')[0]).toHaveAccessibleName(/^h1, /);
    expect(screen.getByText('White: engine. Black: you.')).toBeInTheDocument();
  });

  it('starts a new game', async () => {
    const { user, board } = await runDemo();
    await user.click(screen.getByRole('button', { name: 'Play White' }));
    await user.type(screen.getByRole('textbox', { name: 'Move' }), 'e4{Enter}');
    expect(moveItems()).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'New game' }));
    expect(moveItems()).toEqual([]);
    expect(cell(board, 'e2, white pawn')).toBeInTheDocument();
    expect(screen.getByText('No moves yet.')).toBeInTheDocument();
  });

  it('offers depths 1 to 4', async () => {
    const { user } = await runDemo();
    const group = screen.getByRole('radiogroup', { name: 'Depth' });
    const radios = within(group).getAllByRole('radio');
    expect(radios.map((radio) => radio.getAttribute('value'))).toEqual(['1', '2', '3', '4']);
    expect(within(group).getByRole('radio', { name: '3' })).toBeChecked();
    await user.click(within(group).getByRole('radio', { name: '1' }));
    expect(within(group).getByRole('radio', { name: '1' })).toBeChecked();
  });

  it('slides the moved piece only when motion is allowed', async () => {
    const still = await runDemo({ os: createMockOs({ reducedMotion: true }) });
    await still.user.click(screen.getByRole('button', { name: 'Play White' }));
    await still.user.type(screen.getByRole('textbox', { name: 'Move' }), 'e4{Enter}');
    expect(still.container.querySelector('.chess-piece--slide')).toBeNull();
    expect(still.container.querySelector('.chess--motion')).toBeNull();
    still.unmount();

    const moving = await runDemo();
    await moving.user.click(screen.getByRole('button', { name: 'Play White' }));
    await moving.user.type(screen.getByRole('textbox', { name: 'Move' }), 'e4{Enter}');
    expect(moving.container.querySelector('[data-square="e4"] .chess-piece--slide')).not.toBeNull();
    expect(moving.container.querySelector('.chess--motion')).not.toBeNull();
  });
});
