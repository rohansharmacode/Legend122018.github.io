/*
 * The launcher: a small palette with a command line and a list of every app.
 * Type a mnemonic and press Enter, or press the same mnemonic in the list.
 * Nothing needs typing: every app has a button, here and on the dock.
 * It is a dialog that is not modal: Tab can leave it, Esc closes it.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { LISTING_APP, keyBarEntries, listingNeedsSymbol, type KeyBarEntry } from './commands';
import { LAUNCHER_NAME } from './Dock';
import { AppIcon } from './icons';

export interface LauncherProps {
  /** Run a line of text. Gives the reply to show. */
  onRun: (text: string) => string;
  onClose: () => void;
}

export function Launcher({ onRun, onClose }: LauncherProps) {
  const [text, setText] = useState('');
  const [reply, setReply] = useState('');
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
  }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim() === '') {
      return;
    }
    setReply(onRun(text));
    setText('');
  };

  const press = (entry: KeyBarEntry) => {
    if (entry.appId === LISTING_APP) {
      // This one needs a symbol. Start the line and let the visitor finish it.
      setText(`${entry.word} `);
      setReply(listingNeedsSymbol());
      input.current?.focus();
      return;
    }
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
          {LAUNCHER_NAME}
        </h2>
        <button type="button" className="btn" onClick={onClose}>
          Close launcher
        </button>
      </div>
      <form className="os-cmd" onSubmit={submit}>
        <label className="os-cmd__prompt" htmlFor="os-command">
          <span aria-hidden="true">GO&gt;</span>
          <span className="visually-hidden">Command line</span>
        </label>
        <input
          id="os-command"
          ref={input}
          className="field os-cmd__input"
          type="text"
          value={text}
          placeholder="A mnemonic, then Enter. Try MM or HELP."
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" className="btn btn--primary">
          GO
        </button>
      </form>
      {/* The shell announces the reply through its live region. This copy is for the eye. */}
      <p className="os-cmd__reply">{reply}</p>
      <nav className="os-keys focus-inset" aria-label="Apps">
        <ul>
          {keyBarEntries().map((entry) => (
            <li key={entry.word}>
              <button type="button" className="os-key" onClick={() => press(entry)}>
                <span className="os-key__art" aria-hidden="true">
                  {entry.appId ? <AppIcon id={entry.appId} /> : null}
                </span>
                <span className="os-chip">{entry.word}</span>{' '}
                <span className="os-key__name">{entry.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </section>
  );
}
