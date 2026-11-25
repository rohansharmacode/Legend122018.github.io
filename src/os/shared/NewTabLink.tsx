/*
 * A link to another site. It opens in a new tab, and says so to screen readers.
 * Shared by the content apps.
 */
import type { ReactNode } from 'react';

export interface NewTabLinkProps {
  href: string;
  className?: string;
  children: ReactNode;
}

export function NewTabLink({ href, className, children }: NewTabLinkProps) {
  return (
    <a href={href} className={className} target="_blank" rel="noopener">
      {children}
      <span className="visually-hidden"> (opens in a new tab)</span>
    </a>
  );
}
