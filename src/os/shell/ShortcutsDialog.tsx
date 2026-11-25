/*
 * Help. It starts in plain words with how the desk works, then gives the keyboard table.
 * A dialog that is not modal: Tab can leave it, Esc closes it.
 */
import { Fragment, useEffect, useRef } from 'react';
import { SHORTCUTS } from './keymap';

export const HELP_TITLE = 'Help';

/** "How this desk works", one point per line. */
export const HOW_IT_WORKS: readonly string[] = [
  'The labelled dock at the bottom opens every section. The desktop icons use the same names.',
  'Drag a window by its title bar. The buttons on the right snap it left or right, fill the screen or close it. A double-click on the title bar also fills the screen.',
  'Reset desk, in the top bar, closes every window and shows the Summary again. The desk keeps your windows until you close this tab.',
  'Plain view, in the top bar, shows every section on one page that prints well.',
  'Menu, or Ctrl+K, takes a typed word such as experience or chess. The Console does the same and more. You need neither.',
];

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
