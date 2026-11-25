/*
 * The Menu: a small palette with a line to type a word and a list of the dock apps,
 * then Projects, Education, Skills, About this site, Plain view, Reset desk and Help.
 * As the visitor types, the list keeps only the entries whose name, tag or alias starts
 * with the text. Enter runs the typed word, or the first entry left in the list when the
 * word is not known. A known word with no entry of its own (copy, dark, a project code)
 * says that Enter runs it.
 * Nothing needs typing: every entry has a button, here and on the dock.
 * It is a dialog that is not modal: Tab can leave it, Esc closes it.
 *
 * The file and its props keep the old name "Launcher". Only the visible name changed.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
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
  const shown = useMemo(() => filterEntries(ENTRIES, text), [text]);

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
        />
        <button type="submit" className="btn btn--primary">
          GO
        </button>
      </form>
      {/* The shell announces the reply through its live region. This copy is for the eye. */}
      <p className="os-cmd__reply">{reply}</p>
      <nav className="os-keys focus-inset" aria-label="Sections">
        {shown.length > 0 ? (
          <ul>
            {shown.map((entry) => (
              <li key={entry.word}>
                <button type="button" className="os-key" onClick={() => press(entry)}>
                  <span className="os-key__art" aria-hidden="true">
                    {entry.appId ? <AppIcon id={entry.appId} /> : null}
                  </span>
                  <span className="os-key__name">{entry.name}</span>
                  {entry.tag ? (
                    <>
                      {' '}
                      <span className="os-chip" title={tagTip(entry.tag, entry.name)}>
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
