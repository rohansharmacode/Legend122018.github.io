/*
 * The Theme panel: a small dialog under the Theme button in the top bar. It is not modal.
 * Four radios, one per theme. Each row shows four swatches (page, surface, accent and
 * second accent), the label and one line. A pick applies at once. Esc or Close shuts the
 * panel and puts focus back on the Theme button. A press outside it shuts it too.
 *
 * The swatches read the tokens of their own theme: each row of swatches sets data-theme,
 * so no colour is typed here.
 */
import { useEffect, useRef, type RefObject } from 'react';
import { THEMES, type Theme } from './themes';

export const THEME_PANEL_NAME = 'Theme';

export interface ThemePanelProps {
  theme: Theme;
  onPick: (theme: Theme) => void;
  /** Close the panel. `refocus` is true when focus should go back to the Theme button. */
  onClose: (refocus: boolean) => void;
  /** The Theme button. The panel sits under it, and a press on it is not "outside". */
  anchor: RefObject<HTMLButtonElement | null>;
}

/** Pixels between the right edge of the panel and the right edge of the page. */
function rightOffset(anchor: HTMLElement | null): number | undefined {
  if (!anchor) {
    return undefined;
  }
  const box = anchor.getBoundingClientRect();
  if (box.width === 0) {
    return undefined;
  }
  return Math.max(8, Math.round(window.innerWidth - box.right));
}

export function ThemePanel({ theme, onPick, onClose, anchor }: ThemePanelProps) {
  const panel = useRef<HTMLElement>(null);
  const right = rightOffset(anchor.current);

  // Focus starts on the theme in use, as in any radio group.
  useEffect(() => {
    panel.current?.querySelector<HTMLInputElement>('input:checked')?.focus();
  }, []);

  // A press outside the panel and its button shuts it, and leaves focus where it lands.
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target || panel.current?.contains(target) || anchor.current?.contains(target)) {
        return;
      }
      onClose(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [anchor, onClose]);

  return (
    <section
      ref={panel}
      className="os-theme"
      role="dialog"
      aria-label={THEME_PANEL_NAME}
      style={right === undefined ? undefined : { right }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          onClose(true);
        }
      }}
    >
      <fieldset className="os-theme__set">
        <legend className="os-theme__legend">{THEME_PANEL_NAME}</legend>
        {THEMES.map((item) => (
          <label key={item.id} className="os-theme__row">
            <input
              type="radio"
              name="os-theme"
              value={item.id}
              checked={theme === item.id}
              onChange={() => onPick(item.id)}
            />
            <span className="os-theme__swatches" data-theme={item.id} aria-hidden="true">
              <span className="os-theme__swatch os-theme__swatch--bg" />
              <span className="os-theme__swatch os-theme__swatch--surface" />
              <span className="os-theme__swatch os-theme__swatch--accent" />
              <span className="os-theme__swatch os-theme__swatch--accent-2" />
            </span>
            <span className="os-theme__text">
              <span className="os-theme__label">{item.label}</span>
              <span className="os-theme__line">{item.line}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <button type="button" className="btn os-theme__close" onClick={() => onClose(true)}>
        Close theme
      </button>
    </section>
  );
}
