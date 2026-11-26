/*
 * The four desk themes. The colours live in os.css and tokens.css, keyed by data-theme.
 * Here are only the ids, the visible labels and the one line the Theme panel shows.
 */

/** The data-theme id of each theme. */
export type Theme = 'desk' | 'paper' | 'ledger' | 'contrast';

export interface ThemeInfo {
  id: Theme;
  /** The visible label, in the Theme panel, the Menu and the replies. */
  label: string;
  /** One line under the label in the Theme panel. */
  line: string;
}

/** In the order of the Theme panel. Teletext (Dark) is the default. */
export const THEMES: readonly ThemeInfo[] = [
  { id: 'desk', label: 'Dark', line: 'Lemon on blue-black. The default.' },
  { id: 'paper', label: 'Light', line: 'Ink on cool white.' },
  { id: 'ledger', label: 'Ledger', line: 'Navy ink on green ledger paper.' },
  { id: 'contrast', label: 'High contrast', line: 'White on black, yellow frames.' },
];

export const DEFAULT_THEME: Theme = 'desk';

/** A stored value, read back. Anything unknown falls back to the default. */
export function readTheme(value: string | null | undefined): Theme {
  return THEMES.find((theme) => theme.id === value)?.id ?? DEFAULT_THEME;
}

export function themeLabel(id: Theme): string {
  return THEMES.find((theme) => theme.id === id)?.label ?? id;
}

/** Said when a theme is picked, by any route: "Theme: Ledger." */
export function themeMessage(id: Theme): string {
  return `Theme: ${themeLabel(id)}.`;
}
