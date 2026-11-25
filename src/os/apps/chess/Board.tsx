/*
 * The board: a grid of 64 squares that works with a keyboard or a pointer.
 * Arrow keys move between squares. Enter or Space picks a piece, then drops it.
 * Esc puts the piece back. Only one square is in the Tab order at a time.
 */
import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { Piece } from './pieces';
import { squareLabel, stepSquare, viewPosition, viewSquares } from './state';

interface BoardProps {
  fen: string;
  flipped: boolean;
  selected: Square | null;
  /** Squares the selected piece may move to. */
  targets: readonly Square[];
  last: { from: Square; to: Square } | null;
  /** Slide the piece that just moved. False under reduced motion. */
  animate: boolean;
  onActivate(square: Square): void;
  onCancel(): void;
}

type Occupant = { color: Color; type: PieceSymbol };

const ARROWS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

export function Board({ fen, flipped, selected, targets, last, animate, onActivate, onCancel }: BoardProps) {
  const [cursor, setCursor] = useState<Square>('e2');
  const cells = useRef(new Map<Square, HTMLDivElement>());

  const pieces = useMemo(() => {
    const map = new Map<Square, Occupant>();
    for (const row of new Chess(fen).board()) {
      for (const cell of row) {
        if (cell) map.set(cell.square, { color: cell.color, type: cell.type });
      }
    }
    return map;
  }, [fen]);

  const rows = useMemo(() => viewSquares(flipped), [flipped]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (ARROWS.has(event.key)) {
      event.preventDefault();
      const next = stepSquare(cursor, event.key, flipped);
      setCursor(next);
      cells.current.get(next)?.focus();
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onActivate(cursor);
    } else if (event.key === 'Escape' && selected) {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    }
  };

  /** How far the last piece travelled, in squares, as the viewer sees it. */
  const slide = (square: Square): CSSProperties | undefined => {
    if (!animate || !last || last.to !== square) return undefined;
    const from = viewPosition(last.from, flipped);
    const to = viewPosition(last.to, flipped);
    return { '--chess-dx': from.column - to.column, '--chess-dy': from.row - to.row } as CSSProperties;
  };

  return (
    <div className="chess-frame">
      <div className="chess-ranks" aria-hidden="true">
        {rows.map((row) => (
          <span key={row[0]}>{row[0]?.charAt(1)}</span>
        ))}
      </div>
      <div className="chess-board" role="grid" aria-label="Chess board" onKeyDown={onKeyDown}>
        {rows.map((row) => (
          <div className="chess-row" role="row" key={row[0]}>
            {row.map((square) => {
              const piece = pieces.get(square);
              const isTarget = targets.includes(square);
              const { column, row: line } = viewPosition(square, flipped);
              const classes = [
                'chess-cell',
                (column + line) % 2 === 0 ? 'chess-cell--light' : 'chess-cell--dark',
                selected === square ? 'chess-cell--selected' : '',
                isTarget ? 'chess-cell--target' : '',
                last && (last.from === square || last.to === square) ? 'chess-cell--last' : '',
              ];
              const style = slide(square);
              return (
                <div
                  key={square}
                  ref={(element) => {
                    if (element) cells.current.set(square, element);
                    else cells.current.delete(square);
                  }}
                  className={classes.filter(Boolean).join(' ')}
                  role="gridcell"
                  tabIndex={square === cursor ? 0 : -1}
                  aria-label={`${squareLabel(square, piece)}${isTarget ? ', legal move' : ''}`}
                  aria-selected={selected === square}
                  data-square={square}
                  onFocus={() => setCursor(square)}
                  onClick={() => {
                    setCursor(square);
                    onActivate(square);
                  }}
                >
                  {piece && (
                    <Piece
                      // A new key for each move restarts the slide.
                      key={style ? `${square}-${fen}` : square}
                      type={piece.type}
                      colour={piece.color}
                      className={style ? 'chess-piece--slide' : undefined}
                      style={style}
                    />
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="chess-files" aria-hidden="true">
        {(rows[7] ?? []).map((square) => (
          <span key={square}>{square.charAt(0)}</span>
        ))}
      </div>
    </div>
  );
}
