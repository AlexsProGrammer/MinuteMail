import React, { useCallback, useEffect, useRef } from 'react';
import { SHORTCUT_KEYS } from '../hooks/useShortcuts';
import { useTranslation } from 'react-i18next';

// Never add "allow-scripts": together with "allow-same-origin", an email could
// remove its own sandbox and act as the logged-in user.
// "allow-same-origin" lets the app catch link clicks. Without the second
// "allow-popups" value, an opened website would be restricted too.
export const EMAIL_SANDBOX = 'allow-same-origin allow-popups allow-popups-to-escape-sandbox';

export interface EmailLink {
  href: string;
  /** What the email shows for this link. */
  text: string;
}

interface EmailFrameProps {
  srcDoc: string;
  /** A click on a disabled link. */
  onLink: (link: EmailLink) => void;
}

const EmailFrame: React.FC<EmailFrameProps> = ({ srcDoc, onLink }) => {
  const { t } = useTranslation();
  const stopListening = useRef<() => void>(() => {});
  const onLinkRef = useRef(onLink);
  useEffect(() => {
    onLinkRef.current = onLink;
  });
  useEffect(() => () => stopListening.current(), []);

  const handleLoad = useCallback((event: React.SyntheticEvent<HTMLIFrameElement>) => {
    stopListening.current();
    const doc = event.currentTarget.contentDocument;
    if (!doc) return;

    // Enabled links have no "data-href" and are left to the browser.
    const openDialog = (e: Event) => {
      // Not instanceof: the elements belong to the frame.
      const link = (e.target as Element).closest?.('a[data-href], area[data-href]');
      if (!link) return;
      e.preventDefault();
      const text = link.textContent?.trim() || link.querySelector('img')?.alt || '';
      onLinkRef.current({ href: link.getAttribute('data-href')!, text });
    };
    const onAuxClick = (e: MouseEvent) => {
      if (e.button === 1) openDialog(e); // The right button opens the context menu.
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') openDialog(e);
      // Key presses inside the frame do not reach the app.
      // Escape and the shortcuts of the inbox are passed on.
      const forwarded = e.key === 'Escape' || SHORTCUT_KEYS.includes(e.key);
      if (forwarded && !e.ctrlKey && !e.metaKey && !e.altKey) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: e.key }));
      }
    };

    doc.addEventListener('click', openDialog);
    doc.addEventListener('auxclick', onAuxClick);
    doc.addEventListener('keydown', onKeyDown);
    stopListening.current = () => {
      doc.removeEventListener('click', openDialog);
      doc.removeEventListener('auxclick', onAuxClick);
      doc.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return (
    <iframe
      // A new frame for a new document: changing "srcDoc" would add to the history.
      key={srcDoc}
      title={t('viewer.frame')}
      sandbox={EMAIL_SANDBOX}
      referrerPolicy="no-referrer"
      srcDoc={srcDoc}
      onLoad={handleLoad}
      // Stays white in dark mode: the colours of an email are its sender's.
      style={{ colorScheme: 'light' }}
      className="block h-full w-full border-0 bg-white"
    />
  );
};

export default EmailFrame;
