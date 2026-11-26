/*
 * Help. It starts in plain words with how the desk works, then explains the short words
 * and codes on the desk, then gives the keyboard table.
 * A dialog that is not modal: Tab can leave it, Esc closes it.
 */
import { Fragment, useEffect, useRef } from 'react';
import { getApp } from '../registry';
import { deskTree, instruments } from '../shared/deskTree';
import { MENU_NAME, MENU_WORD } from './Dock';
import { DOCK_APPS } from './dockOrder';
import { SHORTCUTS } from './keymap';

export const HELP_TITLE = 'Help';

/** "How this desk works", one point per line. */
export const HOW_IT_WORKS: readonly string[] = [
  'The labelled dock at the bottom opens every section. The desktop icons use the same names.',
  'Two to four windows share the screen in even tiles. Drag a title bar to lift a window out; Tile window puts it back. The buttons on the right also fill the screen or close the window.',
  'Reset desk, in the top bar, closes every window and shows the Summary again. The desk keeps your windows until you close this tab.',
  'Theme, in the top bar, picks one of four colour schemes: Dark, Light, Ledger or High contrast.',
  'Plain view, in the top bar, shows every section on one page that prints well.',
  'Menu, or Ctrl+K, takes a typed word such as experience or chess. The Console does the same and more. You need neither.',
];

/** One row of "Words on this desk": a word or code and what it means. */
export interface Gloss {
  term: string;
  meaning: string;
}

/**
 * "Words on this desk". Tags, codes and folder notes are read from the registry and the
 * desk tree, so the list cannot drift from what the desk shows.
 */
export function glossary(): Gloss[] {
  // Dock order, then the Reader, which is not on the dock.
  const tags = [...DOCK_APPS, 'viewer' as const].map((id) => {
    const app = getApp(id);
    return `${app.mnemonic} ${app.title}`;
  });
  const codes = instruments()
    .slice(0, 3)
    .map((item) => item.symbol);
  const folders = deskTree.flatMap((node) =>
    node.kind === 'folder' ? [`${node.name}/ ${node.note.replace(/, \d+ files?$/, '').toLowerCase()}`] : [],
  );
  return [
    {
      term: 'Tags',
      meaning: `The short capitals after a name. Type one in the ${MENU_NAME} to open its window: ${tags.join(', ')}, BOOK Projects.`,
    },
    { term: MENU_WORD, meaning: `The ${MENU_NAME}. Its tile comes first in the dock.` },
    {
      term: 'Project codes',
      meaning: `${codes.join(', ')} and the rest name one project each. The Projects table in the Summary lists every code.`,
    },
    { term: 'Folders', meaning: `In Files: ${folders.join(', ')}.` },
    {
      term: 'Ticker',
      meaning:
        "MM SIM is the market-making simulator. MAX DD is maximum drawdown. QT EXCHANGE is Queen's Tower Exchange. Point at an item to read it in full.",
    },
    { term: 'LON', meaning: 'London time, at the right of the top bar on a wide screen.' },
  ];
}

export interface HelpDialogProps {
  onClose: () => void;
}

export function HelpDialog({ onClose }: HelpDialogProps) {
  const frame = useRef<HTMLElement>(null);

  useEffect(() => {
    frame.current?.focus();
  }, []);

  return (
    <section
      ref={frame}
      className="os-help focus-inset"
      role="dialog"
      aria-labelledby="os-help-title"
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="os-help__bar">
        <h2 id="os-help-title" className="os-window__title">
          {HELP_TITLE}
        </h2>
        <button type="button" className="btn" onClick={onClose}>
          Close help
        </button>
      </div>
      {/* The text can scroll, so the keyboard must be able to reach it. */}
      <div className="os-help__body focus-inset" role="group" aria-label="Help text" tabIndex={0}>
        <h3 className="os-help__heading">How this desk works</h3>
        <ul className="os-help__how">
          {HOW_IT_WORKS.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <h3 className="os-help__heading">Words on this desk</h3>
        <dl className="os-help__glossary">
          {glossary().map((gloss) => (
            <div key={gloss.term}>
              <dt>{gloss.term}</dt>
              <dd>{gloss.meaning}</dd>
            </div>
          ))}
        </dl>
        <h3 className="os-help__heading">Keyboard</h3>
        <p>
          Alt is Option on a Mac. The last column names the button that does the same, or another
          way when there is no button.
        </p>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Action</th>
              <th scope="col">Keys</th>
              <th scope="col">Button</th>
            </tr>
          </thead>
          <tbody>
            {SHORTCUTS.map((shortcut) => (
              <tr key={shortcut.action}>
                <th scope="row">{shortcut.action}</th>
                <td>
                  {shortcut.chords.map((chord, index) => (
                    <Fragment key={chord.join('+')}>
                      {index > 0 ? ' or ' : null}
                      {chord.map((key, position) => (
                        <Fragment key={key}>
                          {position > 0 ? '+' : null}
                          <kbd className="kbd">{key}</kbd>
                        </Fragment>
                      ))}
                    </Fragment>
                  ))}
                  {shortcut.note ? <span className="os-help__note"> {shortcut.note}</span> : null}
                </td>
                <td>
                  {shortcut.buttons.join(', ')}
                  {shortcut.buttons.length > 0 && shortcut.also ? '. ' : null}
                  {shortcut.also ?? null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>Arrow keys move inside the dock and the desktop icons. Each is one Tab stop.</p>
      </div>
    </section>
  );
}
