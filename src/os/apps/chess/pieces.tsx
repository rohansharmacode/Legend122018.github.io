/*
 * The six chess pieces, drawn for this site from plain shapes on a 48 by 48 grid.
 * Each one stands on the same flat base. Colour comes from chess.css through the
 * class names: the body takes the piece colour and the outline takes the other one.
 */
import type { CSSProperties, ReactNode } from 'react';

export type PieceColour = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

const BASE = <rect x="11" y="37" width="26" height="6" rx="1.5" />;

const SHAPES: Record<PieceType, ReactNode> = {
  // Pawn: a ball on a cone.
  p: (
    <>
      <path d="M19 37 L21.5 22 H26.5 L29 37 Z" />
      <circle cx="24" cy="16" r="6.5" />
    </>
  ),
  // Knight: an angular head that looks left, with one eye.
  n: (
    <>
      <path d="M11 22 L22 7 H28 L35 17 V37 H17 L22 28 H14 Z" />
      <circle className="chess-piece-mark" cx="22" cy="15" r="1.6" />
    </>
  ),
  // Bishop: a drop with a slanted cut, a bead on top.
  b: (
    <>
      <path d="M18 37 L20 31 H28 L30 37 Z" />
      <path d="M24 9 C32 17 33 24 28 31 H20 C15 24 16 17 24 9 Z" />
      <circle cx="24" cy="7" r="2.4" />
      <path className="chess-piece-line" d="M26.5 15.5 L21.5 21.5" />
    </>
  ),
  // Rook: a tower with three teeth.
  r: (
    <>
      <path d="M16 37 V19 H32 V37 Z" />
      <path d="M13 8 H18.5 V12 H21.5 V8 H26.5 V12 H29.5 V8 H35 V19 H13 Z" />
    </>
  ),
  // Queen: a five-point crown with a bead on each point.
  q: (
    <>
      <path d="M10 15 L14.5 26 L17 11 L20.5 25 L24 9 L27.5 25 L31 11 L33.5 26 L38 15 L33 37 H15 Z" />
      <circle cx="10" cy="13" r="2" />
      <circle cx="17" cy="9" r="2" />
      <circle cx="24" cy="7" r="2" />
      <circle cx="31" cy="9" r="2" />
      <circle cx="38" cy="13" r="2" />
    </>
  ),
  // King: a cup with a cross above it.
  k: (
    <>
      <path d="M13 19 H35 L31 37 H17 Z" />
      <path d="M22.5 4 H25.5 V7.5 H29 V10.5 H25.5 V19 H22.5 V10.5 H19 V7.5 H22.5 Z" />
      <path className="chess-piece-line" d="M15 26 H33" />
    </>
  ),
};

interface PieceProps {
  type: PieceType;
  colour: PieceColour;
  /** Extra class names, for example the slide animation. */
  className?: string;
  style?: CSSProperties;
}

/** One piece. It is decoration: the square that holds it carries the accessible name. */
export function Piece({ type, colour, className, style }: PieceProps) {
  const classes = `chess-piece chess-piece--${colour}${className ? ` ${className}` : ''}`;
  return (
    <svg className={classes} style={style} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      {SHAPES[type]}
      {BASE}
    </svg>
  );
}
