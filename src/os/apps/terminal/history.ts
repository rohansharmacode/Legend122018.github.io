/*
 * Command history for the Up and Down keys. Pure functions over a small state.
 */

export interface History {
  /** Oldest first. */
  entries: readonly string[];
  /** Position while browsing, or null when the visitor is on a fresh line. */
  index: number | null;
  /** The unfinished line that was in the input when browsing started. */
  draft: string;
}

export interface HistoryStep {
  history: History;
  /** Text to put in the input. */
  value: string;
}

export const EMPTY_HISTORY: History = { entries: [], index: null, draft: '' };

const LIMIT = 100;

/** Add a command that was run. Blank lines and an exact repeat of the last entry are skipped. */
export function record(history: History, command: string): History {
  const text = command.trim();
  const last = history.entries[history.entries.length - 1];
  const entries =
    text === '' || text === last ? history.entries : [...history.entries, text].slice(-LIMIT);
  return { entries, index: null, draft: '' };
}

/** Up: one step back. Gives null when there is no history. */
export function older(history: History, current: string): HistoryStep | null {
  if (history.entries.length === 0) {
    return null;
  }
  const index = history.index === null ? history.entries.length - 1 : Math.max(0, history.index - 1);
  const draft = history.index === null ? current : history.draft;
  return {
    history: { entries: history.entries, index, draft },
    value: history.entries[index] ?? '',
  };
}

/** Down: one step forward. After the newest entry it gives back the draft. Null when not browsing. */
export function newer(history: History): HistoryStep | null {
  if (history.index === null) {
    return null;
  }
  const index = history.index + 1;
  if (index >= history.entries.length) {
    return {
      history: { entries: history.entries, index: null, draft: '' },
      value: history.draft,
    };
  }
  return {
    history: { entries: history.entries, index, draft: history.draft },
    value: history.entries[index] ?? '',
  };
}
