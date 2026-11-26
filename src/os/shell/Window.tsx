/*
 * One window: the frame, its buttons, and the app inside.
 * The frame is a dialog that is not modal. Tab leaves it like any other part of the page.
 * Every pointer action here also has a button and a key.
 *
 * The buttons follow the place of the window (see layout in wm.ts):
 *   a tile      Float window, Move to first place (not on the first tile), Maximise, Close
 *   floating    Tile window, Maximise, Close
 *   alone       Maximise, Close
 * Maximise reads Restore while the window is maximised. The Move button is for the keyboard.
 */
import {
  Component,
  Suspense,
  lazy,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type LazyExoticComponent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { getApp } from '../registry';
import { tagTip } from '../shared/copy';
import type { AppComponent, AppId, OsApi } from '../types';
import {
  AppIcon,
  CloseIcon,
  FirstIcon,
  FloatIcon,
  GripIcon,
  MaximiseIcon,
  MoveIcon,
  TileIcon,
} from './icons';
import { MOVE_HINT, RESIZE_HINT, type Mode } from './keymap';
import type { Placed, Win, WmAction } from './wm';

const lazyApps = new Map<AppId, LazyExoticComponent<AppComponent>>();

function lazyApp(id: AppId): LazyExoticComponent<AppComponent> {
  let component = lazyApps.get(id);
  if (!component) {
    component = lazy(getApp(id).load);
    lazyApps.set(id, component);
  }
  return component;
}

interface BoundaryProps {
  appId: AppId;
  children: ReactNode;
}

/** Keeps a broken app inside its own window. The rest of the desk carries on. */
class AppBoundary extends Component<BoundaryProps, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(): void {
    // Forget the failed import, so closing and opening the window tries again.
    lazyApps.delete(this.props.appId);
  }

  override render(): ReactNode {
    if (this.state.failed) {
      return (
        <p className="os-window__note" role="alert">
          This app failed to load. Close the window and open it again, or use the plain view.
        </p>
      );
    }
    return this.props.children;
  }
}

/** DOM id of a window frame. */
export function windowDomId(id: string): string {
  return `window-${id}`;
}

export interface WindowProps {
  win: Win;
  /** Where to draw the window, and how it is placed. */
  placed: Placed;
  focused: boolean;
  /** The keyboard mode this window is in, if any. */
  mode: Mode | null;
  /** False for windows that are on screen at load, so nothing fades in over the content. */
  animate: boolean;
  os: OsApi;
  dispatch: Dispatch<WmAction>;
  onClose: (id: string) => void;
  onMode: (mode: Mode, id: string) => void;
}

interface Drag {
  pointerX: number;
  pointerY: number;
  /** Start position for a move, or start size for a resize. */
  a: number;
  b: number;
  moved: boolean;
  /** A tile lifts out once the pointer has gone 12 pixels. Then it floats. */
  lift: boolean;
  /** Where the pointer took hold, inside the frame. */
  grabX: number;
  grabY: number;
}

interface TipButtonProps {
  label: string;
  /** The key chord that does the same, for example "Alt+W". The tip shows it. */
  keys?: string;
  pressed?: boolean;
  onClick: () => void;
  children: ReactNode;
}

/**
 * A title bar button with a tooltip. The tip shows at once on hover and on keyboard focus,
 * the pointer can move onto it, and Esc hides it (WCAG 1.4.13). Its text is the label,
 * then the key chord when there is one: "Close (Alt+W)".
 */
function TipButton({ label, keys, pressed, onClick, children }: TipButtonProps) {
  return (
    <span className="os-tip">
      <button
        type="button"
        className="btn btn--icon"
        aria-label={label}
        {...(keys ? { 'aria-keyshortcuts': keys } : {})}
        {...(pressed === undefined ? {} : { 'aria-pressed': pressed })}
        onClick={onClick}
      >
        {children}
      </button>
      <span className="os-tip__text" aria-hidden="true">
        {keys ? `${label} (${keys})` : label}
      </span>
    </span>
  );
}

/** A pointer must travel this far before a press counts as a drag of a floating window. */
const DRAG_START = 3;
/** A tile must be dragged this far before it lifts out and floats. */
export const LIFT_START = 12;

/** Content further below than this counts as "more below". */
const MORE_SLACK = 8;

/**
 * Watches a scrolling element. Gives true while it can scroll further down, and calls
 * onOverflow with how far its content runs past its bottom edge. It follows scrolling,
 * a change of size and new content.
 */
function useMoreBelow(
  element: HTMLElement | null,
  onOverflow: (overflow: number) => void,
  /** A change here checks again, though nothing changed size: a tile that has just floated. */
  recheck: string,
): boolean {
  const [more, setMore] = useState(false);
  const report = useRef(onOverflow);
  report.current = onOverflow;
  useEffect(() => {
    if (!element) {
      return;
    }
    const check = () => {
      setMore(element.scrollHeight - element.scrollTop - element.clientHeight > MORE_SLACK);
      report.current(element.scrollHeight - element.clientHeight);
    };
    check();
    element.addEventListener('scroll', check, { passive: true });
    if (typeof ResizeObserver === 'undefined') {
      return () => element.removeEventListener('scroll', check);
    }
    const sizes = new ResizeObserver(check);
    const watch = () => {
      sizes.disconnect();
      sizes.observe(element);
      for (const child of Array.from(element.children)) {
        sizes.observe(child);
      }
      check();
    };
    watch();
    // The app arrives after its chunk loads: watch the new content too.
    const children = typeof MutationObserver === 'undefined' ? null : new MutationObserver(watch);
    children?.observe(element, { childList: true });
    return () => {
      element.removeEventListener('scroll', check);
      sizes.disconnect();
      children?.disconnect();
    };
  }, [element, recheck]);
  return more;
}

export function Window({ win, placed, focused, mode, animate, os, dispatch, onClose, onMode }: WindowProps) {
  const app = getApp(win.appId);
  const App = lazyApp(win.appId);
  const { rect, role } = placed;
  const titleId = `${windowDomId(win.id)}-title`;
  const hintId = `${windowDomId(win.id)}-hint`;
  // Decide once, when the window appears, whether it may fade in.
  const [fadeIn] = useState(animate);
  const drag = useRef<Drag | null>(null);
  const frame = useRef<HTMLElement>(null);
  const [body, setBody] = useState<HTMLDivElement | null>(null);
  // A window with room to grow is never shorter than its content needs.
  const canGrow = (role === 'floating' || role === 'alone') && !win.max && !win.sized;
  const moreBelow = useMoreBelow(
    body,
    (overflow) => {
      if (canGrow && overflow > 1 && frame.current) {
        dispatch({ type: 'fit', id: win.id, height: frame.current.offsetHeight + overflow });
      }
    },
    canGrow ? 'grow' : 'keep',
  );
  const resizeDragged = useRef(false);
  // Esc hides the tooltips of the title bar buttons until the pointer or focus moves on.
  // It works wherever focus is, so a tip shown by hover alone can be dismissed too.
  const [tipsHidden, setTipsHidden] = useState(false);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setTipsHidden(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const startDrag = (event: ReactPointerEvent<HTMLElement>, a: number, b: number, lift = false) => {
    const box = frame.current?.getBoundingClientRect();
    drag.current = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      a,
      b,
      moved: false,
      lift,
      grabX: box ? event.clientX - box.left : 0,
      grabY: box ? event.clientY - box.top : 0,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  /** Gives the new pair of values while a drag is under way. */
  const dragged = (event: ReactPointerEvent<HTMLElement>): [number, number] | null => {
    const current = drag.current;
    if (!current) {
      return null;
    }
    const dx = event.clientX - current.pointerX;
    const dy = event.clientY - current.pointerY;
    if (!current.moved && Math.abs(dx) + Math.abs(dy) < DRAG_START) {
      return null;
    }
    current.moved = true;
    return [current.a + dx, current.b + dy];
  };

  const endDrag = () => {
    drag.current = null;
  };

  /** A drag on the title bar: a floating window moves, a tile lifts out after 12 pixels. */
  const onBarMove = (event: ReactPointerEvent<HTMLElement>) => {
    const current = drag.current;
    if (!current) {
      return;
    }
    if (!current.lift) {
      const next = dragged(event);
      if (next) {
        dispatch({ type: 'move', id: win.id, x: next[0], y: next[1] });
      }
      return;
    }
    const dx = event.clientX - current.pointerX;
    const dy = event.clientY - current.pointerY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < LIFT_START) {
      return;
    }
    // It floats under the pointer at the size it had. A maximised window takes the size it
    // has without Maximise, and keeps the place the pointer took hold on its title bar.
    const size = win.max ? placed.base : rect;
    const start = win.max
      ? {
          x: rect.x + current.grabX - Math.min(current.grabX, size.width / 2),
          y: rect.y + current.grabY - Math.min(current.grabY, 14),
        }
      : { x: rect.x, y: rect.y };
    dispatch({
      type: 'float',
      id: win.id,
      rect: { x: start.x + dx, y: start.y + dy, width: size.width, height: size.height },
    });
    drag.current = { ...current, a: start.x, b: start.y, moved: true, lift: false };
  };

  const raise = () => {
    if (!focused) {
      dispatch({ type: 'focus', id: win.id });
    }
  };

  // A new set of arguments starts the app afresh, so apps may read args once.
  const argsKey = win.args ? JSON.stringify(win.args) : '';
  const tiled = role === 'tile' || role === 'tab';
  const floating = role === 'floating';

  return (
    <section
      ref={frame}
      id={windowDomId(win.id)}
      className={fadeIn ? 'os-window os-window--new' : 'os-window'}
      role="dialog"
      aria-labelledby={titleId}
      aria-describedby={mode ? hintId : undefined}
      tabIndex={-1}
      data-app={win.appId}
      data-focused={focused}
      data-place={role}
      data-max={win.max}
      hidden={placed.hidden}
      inert={placed.hidden}
      style={{
        left: rect.x,
        top: rect.y,
        width: rect.width,
        height: rect.height,
        zIndex: win.z,
      }}
      onPointerDownCapture={raise}
      onFocusCapture={raise}
    >
      <div
        className="os-window__bar"
        onPointerDown={(event) => {
          const onButton = (event.target as Element).closest('button');
          if (event.button !== 0 || onButton || role === 'full') {
            return;
          }
          startDrag(event, rect.x, rect.y, !floating || win.max);
        }}
        onPointerMove={onBarMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={(event) => {
          if (role !== 'full' && !(event.target as Element).closest('button')) {
            dispatch({ type: 'toggleMax', id: win.id });
          }
        }}
      >
        <AppIcon id={win.appId} />
        <h2 id={titleId} className="os-window__title">
          {win.title}
        </h2>
        <span className="os-chip" title={tagTip(app.mnemonic, app.title)}>
          {app.mnemonic}
        </span>
        {/* The empty stretch of the bar, where a drag starts. */}
        <span className="os-window__fill" />
        <span
          className="os-window__actions"
          data-tips={tipsHidden ? 'off' : 'on'}
          onPointerLeave={() => setTipsHidden(false)}
          onFocus={() => setTipsHidden(false)}
        >
          {/* Keyboard only: shown while it has keyboard focus. Alt+M does the same. */}
          <button
            type="button"
            className="btn btn--icon os-window__move"
            data-mode="move"
            aria-label="Move window"
            aria-keyshortcuts="Alt+M"
            aria-pressed={mode === 'move'}
            onClick={() => onMode('move', win.id)}
          >
            <MoveIcon />
          </button>
          {tiled ? (
            <TipButton
              label="Float window"
              keys="Alt+T"
              onClick={() => dispatch({ type: 'float', id: win.id })}
            >
              <FloatIcon />
            </TipButton>
          ) : null}
          {floating ? (
            <TipButton
              label="Tile window"
              keys="Alt+T"
              onClick={() => dispatch({ type: 'tileOne', id: win.id })}
            >
              <TileIcon />
            </TipButton>
          ) : null}
          {tiled && !placed.first ? (
            <TipButton
              label="Move to first place"
              onClick={() => dispatch({ type: 'place', id: win.id, place: 'first' })}
            >
              <FirstIcon />
            </TipButton>
          ) : null}
          {role !== 'full' ? (
            <TipButton
              label={win.max ? 'Restore' : 'Maximise'}
              onClick={() => dispatch({ type: 'toggleMax', id: win.id })}
            >
              <MaximiseIcon restored={!win.max} />
            </TipButton>
          ) : null}
          <TipButton label="Close" keys="Alt+W" onClick={() => onClose(win.id)}>
            <CloseIcon />
          </TipButton>
        </span>
      </div>

      {mode ? (
        <p id={hintId} className="os-window__hint">
          {mode === 'move' ? MOVE_HINT : RESIZE_HINT}
        </p>
      ) : null}

      <div className="os-window__body focus-inset" ref={setBody}>
        <AppBoundary key={argsKey} appId={win.appId}>
          <Suspense fallback={<p className="os-window__note">Loading.</p>}>
            <App windowId={win.id} os={os} {...(win.args ? { args: win.args } : {})} />
          </Suspense>
        </AppBoundary>
      </div>

      {/* Screen readers reach all of the content anyway, so the cue is for the eye only. */}
      {moreBelow ? (
        <p className="os-window__more" aria-hidden="true">
          More below
        </p>
      ) : null}

      {/* On show on floating windows. On a tile it shows only while it has keyboard focus. */}
      <button
        type="button"
        className="os-window__grip"
        data-mode="resize"
        aria-label="Resize window"
        aria-keyshortcuts="Alt+R"
        title="Resize window (Alt+R)"
        aria-pressed={mode === 'resize'}
        onPointerDown={(event) => {
          if (event.button === 0) {
            resizeDragged.current = false;
            startDrag(event, rect.width, rect.height);
          }
        }}
        onPointerMove={(event) => {
          const next = dragged(event);
          if (next) {
            resizeDragged.current = true;
            dispatch({ type: 'resize', id: win.id, width: next[0], height: next[1] });
          }
        }}
        onPointerUp={endDrag}
        onPointerCancel={() => {
          endDrag();
          // No click follows a cancelled drag, so forget it here.
          resizeDragged.current = false;
        }}
        onClick={(event) => {
          // A drag ends with a click from the pointer. That click does not start resize mode.
          // A click from the keyboard (detail 0) always does, whatever the last drag left behind.
          const endsDrag = resizeDragged.current && event.detail > 0;
          resizeDragged.current = false;
          if (!endsDrag) {
            onMode('resize', win.id);
          }
        }}
      >
        <GripIcon />
      </button>
    </section>
  );
}
