/*
 * The shortcut list. A dialog that is not modal: Tab can leave it, Esc closes it.
 */
import { Fragment, useEffect, useRef } from 'react';
import { keyBarEntries } from './commands';
import { SHORTCUTS } from './keymap';

export interface ShortcutsDialogProps {
  onClose: () => void;
}

export function ShortcutsDialog({ onClose }: ShortcutsDialogProps) {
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
          Keyboard shortcuts
        </h2>
        <button type="button" className="btn" onClick={onClose}>
          Close shortcuts
        </button>
      </div>
      {/* The list can scroll, so the keyboard must be able to reach it. */}
      <div className="os-help__body focus-inset" role="group" aria-label="Shortcut list" tabIndex={0}>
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
        <h3 className="os-help__heading">Command line</h3>
        <p>
          The GO tile on the dock opens the launcher. Type a word and press Enter. The word GO at
          the end is optional.
        </p>
        <ul className="os-help__words">
          {keyBarEntries().map((entry) => (
            <li key={entry.word}>
              <span className="os-chip">{entry.word}</span> {entry.name}
            </li>
          ))}
        </ul>
        <p>
          Also: NEXT, PREV, CLOSE, TILE, SNAP LEFT, SNAP RIGHT, SNAP FULL, SNAP RESTORE, DESK, PAPER
          and HELP. A symbol from the book opens that project, unless an app owns the word: then
          the app opens.
        </p>
      </div>
    </section>
  );
}
