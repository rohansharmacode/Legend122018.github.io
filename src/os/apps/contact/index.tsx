/*
 * Contact: the email address and two links. No form, no phone, no postal address.
 * The address is plain text that can be selected, with a button that copies it.
 */
import { useState } from 'react';
import { identity } from '../../../content/site';
import { getApp } from '../../registry';
import type { AppProps } from '../../types';
import { linkById, profileLinks, shortUrl } from '../../shared/copy';
import { NewTabLink } from '../../shared/NewTabLink';
import './contact.css';

type CopyState = 'idle' | 'copied' | 'failed';

const STATUS_TEXT: Record<CopyState, string> = {
  idle: '',
  copied: 'Address copied.',
  failed: 'Copy failed. Select the address above.',
};

export default function ContactApp(_props: AppProps) {
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const email = linkById('email');

  const copyAddress = async () => {
    try {
      // The clipboard is missing on pages that are not served securely. That lands in the catch.
      await navigator.clipboard.writeText(identity.email);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  };

  return (
    <section className="contact-app">
      <h2 className="visually-hidden">{getApp('contact').title}</h2>

      <p className="contact-address">{identity.email}</p>

      <p className="contact-actions">
        {email && (
          <a className="btn btn--primary" href={email.href}>
            Write an email
          </a>
        )}
        <button type="button" className="btn" onClick={copyAddress}>
          Copy address
        </button>
      </p>

      {/* Always in the page, so a screen reader hears the text when it changes. */}
      <p className="contact-status" role="status" data-state={copyState}>
        {STATUS_TEXT[copyState]}
      </p>

      <dl className="contact-links">
        {profileLinks().map((link) => (
          <div key={link.id}>
            <dt>{link.label}</dt>
            <dd>
              <NewTabLink href={link.href}>{shortUrl(link.href)}</NewTabLink>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
