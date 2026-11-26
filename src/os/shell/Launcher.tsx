/*
 * The Menu: a list with a line to type a word, then the dock apps, then Projects,
 * Education, Skills, About this site, Plain view, Reset desk, the four themes and Help.
 * Each row is an icon, the name and the tag on the right. The rows run down two columns,
 * so all twenty show at once, even at 1024x768. The current row is lighter, with
 * an accent bar and the name in the accent: the row under the pointer or keyboard focus,
 * or, while there is typed text, the first row left. Down from the line moves into the
 * list, and Up and Down move inside it.
 * As the visitor types, the list keeps only the entries whose name, tag or alias starts
 * with the text. Enter runs the typed word, or the first entry left in the list when the
 * word is not known. A known word with no entry of its own (copy, dark, a project code)
 * says that Enter runs it.
 * Nothing needs typing: every entry has a button, here and on the dock.
 * It is a dialog that is not modal: Tab can leave it, Esc closes it.
 *
 * The file and its props keep the old name "Launcher". Only the visible name changed.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { filterEntries, isKnown, menuEntries, type MenuEntry } from './commands';
import { tagTip } from '../shared/copy';
import { MENU_NAME } from './Dock';
import { AppIcon } from './icons';

export interface LauncherProps {
  /** Run a line of text. Gives the reply to show. */
  onRun: (text: string) => string;
  onClose: () => void;
}

const ENTRIES = menuEntries();

export function Launcher({ onRun, onClose }: LauncherProps) {
  const [text, setText] = useState('');
  const [reply, setReply] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLElement>(null);
  const shown = useMemo(() => filterEntries(ENTRIES, text), [text]);
  const typed = text.trim() !== '';

  /** Up and Down move between the rows. Up from the first row goes back to the line. */
  const onListKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return;
    }
    const rows = [...(list.current?.querySelectorAll<HTMLButtonElement>('.os-key') ?? [])];
    if (rows.length === 0) {
      return;
    }
    event.preventDefault();
    const at = rows.indexOf(document.activeElement as HTMLButtonElement);
    const next = at + (event.key === 'ArrowDown' ? 1 : -1);
    if (next < 0) {
      input.current?.focus();
      return;
    }
    rows[Math.min(next, rows.length - 1)]?.focus();
  };

  useEffect(() => {
    input.current?.focus();
  }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim() === '') {
      return;
    }
    const first = shown[0];
    const line = isKnown(text) || !first ? text : first.word;
    setReply(onRun(line));
    setText('');
  };

  const press = (entry: MenuEntry) => {
    setReply(onRun(entry.word));
  };

  return (
    <section
      className="os-launch"
      role="dialog"
      aria-labelledby="os-launch-title"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="os-launch__bar">
        <h2 id="os-launch-title" className="os-window__title">
          {MENU_NAME}
        </h2>
        <span className="os-launch__keys">
          <kbd className="kbd">Ctrl+K</kbd>
        </span>
        <span className="os-launch__fill" />
        <button type="button" className="btn" onClick={onClose}>
          Close menu
        </button>
      </div>
      <form className="os-cmd" onSubmit={submit}>
        <label className="os-cmd__prompt" htmlFor="os-command">
          <span aria-hidden="true">GO&gt;</span>
          <span className="visually-hidden">Type a word</span>
        </label>
        <input
          id="os-command"
          ref={input}
          className="field os-cmd__input"
          type="text"
          value={text}
          placeholder="Type a word, then Enter. Example: experience"
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              list.current?.querySelector<HTMLButtonElement>('.os-key')?.focus();
            }
          }}
        />
        <button type="submit" className="btn btn--primary">
          GO
        </button>
      </form>
      {/* The shell announces the reply through its live region. This copy is for the eye. */}
      <p className="os-cmd__reply">{reply}</p>
      <nav className="os-keys focus-inset" aria-label="Sections" ref={list} onKeyDown={onListKey}>
        {shown.length > 0 ? (
          // Two columns, filled top to bottom, so every entry shows without scrolling.
          <ul style={{ gridTemplateRows: `repeat(${Math.ceil(shown.length / 2)}, auto)` }}>
            {shown.map((entry, index) => (
              <li key={entry.word}>
                <button
                  type="button"
                  className="os-key"
                  data-current={typed && index === 0}
                  onClick={() => press(entry)}
                >
                  <span className="os-key__art" aria-hidden="true">
                    {entry.appId ? <AppIcon id={entry.appId} /> : null}
                  </span>
                  <span className="os-key__name">{entry.name}</span>
                  {entry.tag ? (
                    <>
                      {' '}
                      <span className="os-key__tag" title={tagTip(entry.tag, entry.name)}>
                        {entry.tag}
                      </span>
                    </>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="os-keys__none">
            {isKnown(text)
              ? `Press Enter to run "${text.trim()}".`
              : 'Nothing starts with that. Press Enter to try the word.'}
          </p>
        )}
      </nav>
    </section>
  );
}
