/*
 * The launcher: a command line and a key bar.
 * Type a mnemonic and press Enter, or press the same mnemonic on the key bar.
 * Nothing needs typing: every app has a button.
 */
import { useState, type FormEvent, type RefObject } from 'react';
import { LISTING_APP, keyBarEntries, listingNeedsSymbol, type KeyBarEntry } from './commands';

export interface CommandLineProps {
  input: RefObject<HTMLInputElement | null>;
  /** Run a line of text. Gives the reply to show. */
  onRun: (text: string) => string;
  /** Esc was pressed in the input: go back to the last window. */
  onEscape: () => void;
}

export function CommandLine({ input, onRun, onEscape }: CommandLineProps) {
  const [text, setText] = useState('');
  const [reply, setReply] = useState('');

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
    <footer className="os-foot">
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
          placeholder="Type a mnemonic, then Enter. Try MM, CHESS or HELP."
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              onEscape();
            }
          }}
        />
        <button type="submit" className="btn btn--primary">
          GO
        </button>
        {/* The shell announces the reply through its live region. This copy is for the eye. */}
        <p className="os-cmd__reply">{reply}</p>
      </form>
      <nav className="os-keys" aria-label="Apps">
        {keyBarEntries().map((entry) => (
          <button
            key={entry.word}
            type="button"
            className="os-key"
            title={entry.name}
            onClick={() => press(entry)}
          >
            <span className="os-chip">{entry.word}</span>{' '}
            <span className="os-key__name">{entry.name}</span>
          </button>
        ))}
      </nav>
    </footer>
  );
}
