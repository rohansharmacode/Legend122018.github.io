import { fireEvent, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { getProject } from '../../../content/site';
import { renderApp } from '../../testing';
import OrderBookApp from './index';

vi.mock('./Panel', () => {
  throw new Error('chunk failed to load');
});

it('keeps the facts on screen when the toy model fails to load', async () => {
  renderApp(OrderBookApp);
  fireEvent.click(screen.getByRole('button', { name: 'Run toy model' }));

  expect(
    await screen.findByText('The toy model failed to load. The facts above still stand.'),
  ).toBeInTheDocument();
  expect(screen.getByText(getProject('market-making-simulator')?.result ?? '')).toBeInTheDocument();
  // The button stays, so the visitor can try again.
  expect(screen.getByRole('button', { name: 'Run toy model' })).toBeInTheDocument();
});
