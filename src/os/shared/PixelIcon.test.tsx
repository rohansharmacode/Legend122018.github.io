import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { APP_IDS } from '../types';
import { EMBLEM, PIXEL_ICONS } from './pixelArt';
import { PixelIcon, pixelRuns } from './PixelIcon';

describe('pixel art', () => {
  it('has a square 16 pixel icon for every app, a folder and a file', () => {
    for (const id of [...APP_IDS, 'folder', 'file'] as const) {
      const art = PIXEL_ICONS[id];
      expect(art, id).toHaveLength(16);
      for (const row of art) {
        expect(row, id).toHaveLength(16);
      }
    }
  });

  it('has a square 24 pixel emblem', () => {
    expect(EMBLEM).toHaveLength(24);
    for (const row of EMBLEM) {
      expect(row).toHaveLength(24);
    }
  });

  it('uses only letters that have a colour token', () => {
    for (const art of [...Object.values(PIXEL_ICONS), EMBLEM]) {
      const drawn = art.join('').replaceAll('.', '').length;
      const covered = pixelRuns(art).reduce((sum, run) => sum + run.width, 0);
      expect(covered).toBe(drawn);
      expect(drawn).toBeGreaterThan(0);
    }
  });
});

describe('pixelRuns', () => {
  it('joins equal neighbours and skips empty pixels', () => {
    expect(pixelRuns(['.aab', 'c..c'])).toEqual([
      { x: 1, y: 0, width: 2, fill: 'var(--accent)' },
      { x: 3, y: 0, width: 1, fill: 'var(--accent-2)' },
      { x: 0, y: 1, width: 1, fill: 'currentColor' },
      { x: 3, y: 1, width: 1, fill: 'currentColor' },
    ]);
  });
});

describe('PixelIcon', () => {
  it('draws a hidden, crisp SVG at the asked size', () => {
    const { container } = render(<PixelIcon art={PIXEL_ICONS.chess} size={32} />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('width', '32');
    expect(svg).toHaveAttribute('viewBox', '0 0 16 16');
    expect(svg).toHaveAttribute('shape-rendering', 'crispEdges');
    expect(container.querySelectorAll('rect').length).toBeGreaterThan(0);
  });
});
