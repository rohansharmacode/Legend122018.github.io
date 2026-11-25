/*
 * Icons drawn for this site. 16px grid, 1.5px stroke, round joins, currentColor.
 * Every icon is decoration: the control beside it carries the name.
 */
import type { ReactNode } from 'react';
import type { AppId } from '../types';

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      className="os-icon"
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

const dot = { fill: 'currentColor', stroke: 'none' } as const;

const APP_GLYPHS: Record<AppId, ReactNode> = {
  // A page with a zigzag bottom edge and two rules.
  home: <path d="M4 2h8v11l-1.33-1.5L9.33 13 8 11.5 6.67 13l-1.34-1.5L4 13zM6 5h4M6 7.5h4" />,
  // A chevron and a flat underscore.
  terminal: <path d="M3 5l3 3-3 3M8.5 11H13" />,
  // Two stacked drawers with handle bars.
  files: <path d="M3 2.5h10v11H3zM3 8h10M7 5.25h2M7 10.75h2" />,
  // A tag with one clipped corner, a hole and two rules.
  viewer: (
    <>
      <path d="M2.5 3.5h8l3 3v6h-11zM5 9.5h6M5 11h4" />
      <circle cx="5" cy="6.25" r="0.75" {...dot} />
    </>
  ),
  // A strip that curls down at the right end, with three dots.
  results: (
    <>
      <path d="M1.5 4.5h10a2.5 2.5 0 0 1 2.5 2.5v6.5M1.5 9.5h8.5V13" />
      <circle cx="3.75" cy="7" r="0.7" {...dot} />
      <circle cx="6.25" cy="7" r="0.7" {...dot} />
      <circle cx="8.75" cy="7" r="0.7" {...dot} />
    </>
  ),
  // A depth ladder: asks shrink upward on the right, bids shrink downward on the left.
  orderbook: <path d="M9 3h2M9 5h3.5M9 7h5M7 9H2M7 11H3.5M7 13H5" />,
  // A pawn.
  chess: (
    <>
      <circle cx="8" cy="4.5" r="2.25" {...dot} />
      <path d="M8 7v3M6 13l1-3h2l1 3M4.5 13.25h7" />
    </>
  ),
  // A dot inside a tilted ellipse, with a small dot riding the ellipse.
  orbit: (
    <>
      <ellipse cx="8" cy="8" rx="6.25" ry="3" transform="rotate(-25 8 8)" />
      <circle cx="8" cy="8" r="1.5" {...dot} />
      <circle cx="13.6" cy="5.4" r="1.1" {...dot} />
    </>
  ),
  // An envelope with an arrow leaving its top right corner.
  contact: <path d="M9 5H2v8h11V9M2 5.5l5.5 4 2-1.5M11 5l3-3M11.5 2H14v2.5" />,
};

export function AppIcon({ id }: { id: AppId }) {
  return <Icon>{APP_GLYPHS[id]}</Icon>;
}

export function MoveIcon() {
  return (
    <Icon>
      <path d="M8 2v12M2 8h12M6 4l2-2 2 2M6 12l2 2 2-2M4 6L2 8l2 2M12 6l2 2-2 2" />
    </Icon>
  );
}

export function SnapIcon({ side }: { side: 'left' | 'right' }) {
  return (
    <Icon>
      <rect x="2.5" y="3.5" width="11" height="9" rx="1" />
      <rect x={side === 'left' ? 2.5 : 8} y="3.5" width="5.5" height="9" rx="1" fill="currentColor" />
    </Icon>
  );
}

export function MaximiseIcon({ restored }: { restored: boolean }) {
  return (
    <Icon>
      {restored ? (
        <rect x="3" y="3" width="10" height="10" rx="1" />
      ) : (
        <path d="M3 5.5h7.5V13H3zM5.5 5.5V3H13v7.5h-2.5" />
      )}
    </Icon>
  );
}

export function CloseIcon() {
  return (
    <Icon>
      <path d="M4 4l8 8M12 4l-8 8" />
    </Icon>
  );
}

export function GripIcon() {
  return (
    <Icon>
      <path d="M13 6l-7 7M13 10l-3 3" />
    </Icon>
  );
}
