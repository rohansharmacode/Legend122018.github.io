import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { experience } from '../../../content/site';
import { getApp } from '../../registry';
import { renderApp } from '../../testing';
import ExperienceApp, { experienceCaption } from './index';

describe('Experience', () => {
  it('is a real table of every role, in the order of the content model', () => {
    renderApp(ExperienceApp);
    expect(screen.getByRole('heading', { name: getApp('experience').title })).toBeInTheDocument();
    const table = screen.getByRole('table', { name: experienceCaption() });
    expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'Role',
      'Organisation',
      'Dates',
    ]);
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(experience.length);
    experience.forEach((item, index) => {
      const row = rows[index] as HTMLElement;
      expect(row).toHaveTextContent(item.role);
      expect(row).toHaveTextContent(item.organisation);
      expect(row).toHaveTextContent(item.summary);
    });
  });

  it('counts the roles in its caption', () => {
    expect(experienceCaption()).toBe(`${experience.length} roles, lead role first.`);
    expect(experienceCaption(1)).toBe('1 role, lead role first.');
  });

  it('shows BAE Systems without any extra step', () => {
    renderApp(ExperienceApp);
    expect(screen.getByText(/BAE Systems/)).toBeVisible();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('leaves the date cell empty when a date is missing', () => {
    renderApp(ExperienceApp);
    const undated = experience.find((item) => !item.dates);
    expect(undated).toBeDefined();
    const row = screen.getByText(undated?.role ?? '').closest('tr') as HTMLElement;
    expect(row.querySelector('.experience-dates')?.textContent).toBe('');
  });
});
