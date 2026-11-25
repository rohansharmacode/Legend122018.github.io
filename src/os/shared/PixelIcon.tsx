/*
 * Draws one piece of pixel art as inline SVG: one rect for each run of equal pixels.
 * Each letter is a colour token, so the art follows the theme. "c" is the text colour
 * of the element around it. Every icon is decoration: the control beside it has the name.
 */
import { memo } from 'react';
import type { PixelArt } from './pixelArt';

const FILLS: Readonly<Record<string, string>> = {
  k: 'var(--on-accent)',
  d: 'var(--surface-2)',
  m: 'var(--border)',
  w: 'var(--text)',
  a: 'var(--accent)',
  b: 'var(--accent-2)',
  g: 'var(--up)',
  p: 'var(--down)',
  c: 'currentColor',
};

export interface PixelRun {
  x: number;
  y: number;
  width: number;
  fill: string;
}

/** Join neighbouring pixels of one colour in a row into one run. Unknown letters are empty. */
export function pixelRuns(art: PixelArt): PixelRun[] {
  const runs: PixelRun[] = [];
  art.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const letter = row[x] ?? '.';
      let end = x + 1;
      while (end < row.length && row[end] === letter) {
        end += 1;
      }
      const fill = FILLS[letter];
      if (fill) {
        runs.push({ x, y, width: end - x, fill });
      }
      x = end;
    }
  });
  return runs;
}

export interface PixelIconProps {
  art: PixelArt;
  /** Side in CSS pixels. Use a whole multiple of the grid, so every pixel stays square. */
  size: number;
  className?: string;
}

export const PixelIcon = memo(function PixelIcon({ art, size, className }: PixelIconProps) {
  const grid = art.length;
  return (
    <svg
      className={className ? `pixel-icon ${className}` : 'pixel-icon'}
      viewBox={`0 0 ${grid} ${grid}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      {pixelRuns(art).map((run) => (
        <rect
          key={`${run.x}-${run.y}`}
          x={run.x}
          y={run.y}
          width={run.width}
          height={1}
          fill={run.fill}
        />
      ))}
    </svg>
  );
});
