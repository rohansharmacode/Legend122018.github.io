import { describe, expect, it } from 'vitest';
import { APP_IDS } from '../os/types';
import {
  awards,
  communities,
  competitions,
  education,
  experience,
  featuredProjects,
  getProject,
  headlineResults,
  identity,
  interests,
  links,
  meta,
  otherProjects,
  projects,
  skills,
  tickerItems,
} from './site';

function isFilled(value: string | undefined): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

function hasUniqueIds(items: { id: string }[]): boolean {
  return new Set(items.map((item) => item.id)).size === items.length;
}

describe('identity and meta', () => {
  it('has every required field', () => {
    expect(isFilled(identity.name)).toBe(true);
    expect(isFilled(identity.headline)).toBe(true);
    expect(isFilled(identity.shortBio)).toBe(true);
    expect(identity.longBio.length).toBe(2);
    expect(identity.longBio.every(isFilled)).toBe(true);
    expect(identity.email).toMatch(/^[^@\s]+@[^@\s]+\.[^@\s]+$/);
    expect(identity.siteUrl).toBe('https://rorosharma.me/');
    expect(isFilled(meta.title)).toBe(true);
    expect(isFilled(meta.description)).toBe(true);
    expect(meta.ogImage.startsWith('/')).toBe(true);
  });
});

describe('links', () => {
  it('uses https for every web link and mailto for email', () => {
    for (const link of links) {
      expect(isFilled(link.label)).toBe(true);
      expect(isFilled(link.text)).toBe(true);
      if (link.id === 'email') {
        expect(link.href).toBe(`mailto:${identity.email}`);
      } else {
        expect(link.href.startsWith('https://')).toBe(true);
        expect(() => new URL(link.href)).not.toThrow();
      }
    }
  });

  it('has one link of each kind', () => {
    expect(links.map((link) => link.id).sort()).toEqual(['email', 'github', 'linkedin', 'website']);
  });
});

describe('headline results', () => {
  it('leads with four results', () => {
    expect(headlineResults).toHaveLength(4);
    expect(hasUniqueIds(headlineResults)).toBe(true);
    for (const result of headlineResults) {
      expect(isFilled(result.place)).toBe(true);
      expect(isFilled(result.event)).toBe(true);
      expect(isFilled(result.sentence)).toBe(true);
    }
  });
});

describe('education', () => {
  it('has complete rows', () => {
    expect(education.length).toBeGreaterThan(0);
    expect(hasUniqueIds(education)).toBe(true);
    for (const entry of education) {
      expect(isFilled(entry.school)).toBe(true);
      expect(isFilled(entry.course)).toBe(true);
      expect(isFilled(entry.dates)).toBe(true);
      expect(entry.details.length).toBeGreaterThan(0);
    }
  });
});

describe('competitions', () => {
  it('has complete rows with unique ids', () => {
    expect(competitions.length).toBeGreaterThan(0);
    expect(hasUniqueIds(competitions)).toBe(true);
    for (const competition of competitions) {
      expect(isFilled(competition.result)).toBe(true);
      expect(isFilled(competition.name)).toBe(true);
      expect(isFilled(competition.date)).toBe(true);
      expect(isFilled(competition.summary)).toBe(true);
    }
  });

  it('points only at projects that exist', () => {
    for (const competition of competitions) {
      if (competition.projectId !== undefined) {
        expect(getProject(competition.projectId)).toBeDefined();
      }
    }
  });
});

describe('projects', () => {
  it('has complete rows with unique ids', () => {
    expect(hasUniqueIds(projects)).toBe(true);
    for (const project of projects) {
      expect(project.id).toMatch(/^[a-z0-9-]+$/);
      expect(isFilled(project.name)).toBe(true);
      expect(isFilled(project.summary)).toBe(true);
      expect(isFilled(project.result)).toBe(true);
      expect(Array.isArray(project.builtWith)).toBe(true);
      expect(project.builtWith.every(isFilled)).toBe(true);
      expect(typeof project.featured).toBe('boolean');
    }
  });

  it('features exactly three projects, listed first', () => {
    expect(featuredProjects().map((project) => project.id)).toEqual([
      'orbit',
      'market-making-simulator',
      'chess-engine',
    ]);
    expect(projects.slice(0, 3).every((project) => project.featured)).toBe(true);
    expect(featuredProjects().length + otherProjects().length).toBe(projects.length);
  });

  it('uses https for every project link', () => {
    for (const project of projects) {
      if (project.link !== undefined) {
        expect(project.link.startsWith('https://')).toBe(true);
        expect(() => new URL(project.link as string)).not.toThrow();
      }
    }
  });

  it('maps each demo app to one project and to a real app id', () => {
    const demoApps = projects.flatMap((project) => (project.app ? [project.app] : []));
    expect(demoApps.sort()).toEqual(['chess', 'orbit', 'orderbook']);
    for (const app of demoApps) {
      expect(APP_IDS).toContain(app);
    }
  });
});

describe('experience', () => {
  it('has complete rows and leads with the trading role', () => {
    expect(hasUniqueIds(experience)).toBe(true);
    expect(experience[0]?.id).toBe('queens-tower-exchange');
    for (const entry of experience) {
      expect(isFilled(entry.role)).toBe(true);
      expect(isFilled(entry.organisation)).toBe(true);
      expect(isFilled(entry.summary)).toBe(true);
      if (entry.dates !== undefined) {
        expect(isFilled(entry.dates)).toBe(true);
      }
    }
  });
});

describe('smaller groups', () => {
  it('has communities, awards, skills and interests', () => {
    expect(communities.length).toBeGreaterThan(0);
    expect(communities.every((community) => isFilled(community.name))).toBe(true);
    expect(hasUniqueIds(awards)).toBe(true);
    expect(awards.every((award) => isFilled(award.title) && isFilled(award.detail))).toBe(true);
    expect(skills.length).toBeGreaterThan(0);
    for (const group of skills) {
      expect(isFilled(group.area)).toBe(true);
      expect(group.skills.length).toBeGreaterThan(0);
      expect(group.skills.every(isFilled)).toBe(true);
    }
    expect(interests.length).toBeGreaterThan(0);
    expect(interests.every(isFilled)).toBe(true);
  });
});

describe('ticker', () => {
  it('has short label and value strings with a spoken detail', () => {
    expect(tickerItems.length).toBeGreaterThan(3);
    for (const item of tickerItems) {
      expect(isFilled(item.label)).toBe(true);
      expect(item.label).toBe(item.label.toUpperCase());
      expect(item.label.length).toBeLessThanOrEqual(16);
      expect(isFilled(item.value)).toBe(true);
      expect(item.value.length).toBeLessThanOrEqual(12);
      expect(isFilled(item.detail)).toBe(true);
    }
    expect(tickerItems).toContainEqual(
      expect.objectContaining({ label: 'BATTLECODE', value: '10/1310' }),
    );
  });
});
