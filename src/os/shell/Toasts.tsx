/*
 * Toasts: short notices about the desk, bottom right, three at most.
 * Each leaves after 5 seconds. While the pointer is over them, or focus is inside them,
 * they stay, and each gets its full 5 seconds again once the pointer or focus leaves.
 * Screen readers hear the same text through the shell's one polite status region, so the
 * cards themselves are not a live region. Each card has a Dismiss button.
 */
import { useEffect, useRef, useState } from 'react';

export interface Toast {
  id: number;
  text: string;
}

/** How long a toast stays when nothing holds it. */
export const TOAST_MS = 5000;
/** Toasts on show at most. A new one pushes out the oldest. */
export const MAX_TOASTS = 3;

/** Add a toast to the list, keeping the newest three. */
export function addToast(toasts: readonly Toast[], toast: Toast): Toast[] {
  return [...toasts, toast].slice(-MAX_TOASTS);
}

interface CardProps {
  toast: Toast;
  held: boolean;
  onDismiss: (id: number) => void;
}

function Card({ toast, held, onDismiss }: CardProps) {
  useEffect(() => {
    if (held) {
      return;
    }
    const timer = setTimeout(() => onDismiss(toast.id), TOAST_MS);
    return () => clearTimeout(timer);
  }, [held, toast.id, onDismiss]);

  return (
    <li className="os-toast">
      <p className="os-toast__text">{toast.text}</p>
      <button type="button" className="btn" onClick={() => onDismiss(toast.id)}>
        Dismiss
      </button>
    </li>
  );
}

export interface ToastsProps {
  toasts: readonly Toast[];
  onDismiss: (id: number) => void;
}

export function Toasts({ toasts, onDismiss }: ToastsProps) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const empty = toasts.length === 0;
  // The list goes when it is empty, and no leave event follows. Start the next one unheld.
  useEffect(() => {
    if (empty) {
      setHovered(false);
      setFocused(false);
    }
  }, [empty]);
  // A dismissed card takes its focused button with it, and no blur follows. Let go then.
  useEffect(() => {
    if (focused && !list.current?.contains(document.activeElement)) {
      setFocused(false);
    }
  }, [toasts, focused]);
  if (empty) {
    return null;
  }
  const held = hovered || focused;
  return (
    <ul
      ref={list}
      className="os-toasts"
      aria-label="Notices"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setFocused(false);
        }
      }}
    >
      {toasts.map((toast) => (
        <Card key={toast.id} toast={toast} held={held} onDismiss={onDismiss} />
      ))}
    </ul>
  );
}
