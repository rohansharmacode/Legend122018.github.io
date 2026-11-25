import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { identity, links } from '../../../content/site';
import { getApp } from '../../registry';
import { renderApp } from '../../testing';
import ContactApp from './index';

const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

function setClipboard(value: unknown) {
  Object.defineProperty(navigator, 'clipboard', { value, configurable: true });
}

afterEach(() => {
  if (original) {
    Object.defineProperty(navigator, 'clipboard', original);
  } else {
    Reflect.deleteProperty(navigator, 'clipboard');
  }
});

describe('Contact', () => {
  it('shows the address as plain text and a mail link', () => {
    renderApp(ContactApp);
    expect(screen.getByRole('heading', { name: getApp('contact').title })).toBeInTheDocument();
    const address = screen.getByText(identity.email);
    expect(address.tagName).toBe('P');
    expect(screen.getByRole('link', { name: 'Write an email' })).toHaveAttribute(
      'href',
      `mailto:${identity.email}`,
    );
  });

  it('has an empty status line from the start', () => {
    renderApp(ContactApp);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('copies the address and confirms it in the status line', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    setClipboard({ writeText });
    renderApp(ContactApp);
    fireEvent.click(screen.getByRole('button', { name: 'Copy address' }));
    expect(await screen.findByText('Address copied.')).toBe(screen.getByRole('status'));
    expect(writeText).toHaveBeenCalledWith(identity.email);
  });

  it('says so when the browser refuses the copy', async () => {
    setClipboard({ writeText: vi.fn(() => Promise.reject(new Error('denied'))) });
    renderApp(ContactApp);
    fireEvent.click(screen.getByRole('button', { name: 'Copy address' }));
    expect(await screen.findByText('Copy failed. Select the address above.')).toBe(
      screen.getByRole('status'),
    );
  });

  it('says so when there is no clipboard at all', async () => {
    setClipboard(undefined);
    renderApp(ContactApp);
    fireEvent.click(screen.getByRole('button', { name: 'Copy address' }));
    expect(await screen.findByText('Copy failed. Select the address above.')).toBeInTheDocument();
  });

  it('links to GitHub and LinkedIn in a new tab, and to nothing else', () => {
    renderApp(ContactApp);
    const external = screen
      .getAllByRole('link')
      .filter((link) => !link.getAttribute('href')?.startsWith('mailto:'));
    expect(external.map((link) => link.getAttribute('href'))).toEqual(
      links.filter((link) => link.id === 'github' || link.id === 'linkedin').map((link) => link.href),
    );
    for (const link of external) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener');
      expect(link.getAttribute('href')).not.toMatch(/x\.com|twitter\.com/);
    }
  });

  it('has no form and no phone link', () => {
    const { container } = renderApp(ContactApp);
    expect(container.querySelector('form, input, textarea')).toBeNull();
    expect(container.querySelector('a[href^="tel:"]')).toBeNull();
  });
});
