import { useEffect, useRef, useState } from 'react';

const OFF_KEY = 'inbox_shortcuts_off';

export const SHORTCUTS = [
  { key: 'j', label: 'shortcuts.next' },
  { key: 'k', label: 'shortcuts.previous' },
  { key: 'Enter', label: 'shortcuts.open' },
  { key: 'u', label: 'shortcuts.unread' },
  { key: '#', label: 'shortcuts.delete' },
  { key: '?', label: 'shortcuts.help' },
];
/** Also forwarded from the frame of an email. */
export const SHORTCUT_KEYS = ['j', 'k', 'u', '#', '?'];

interface ShortcutHandlers {
  /** The open email, if any. */
  openId?: string;
  onOpen: (id: string) => void;
  onUnread: (id: string) => void;
  onDelete: (id: string) => void;
  onHelp: () => void;
}

const isField = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target.matches('textarea, select, input:not([type=checkbox]):not([type=radio])'));

/** The keys of the inbox. They act on the email that has the focus, else on the open one. */
export function useShortcuts(handlers: ShortcutHandlers) {
  const [enabled, setEnabled] = useState(() => localStorage.getItem(OFF_KEY) !== 'true');
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      if (!SHORTCUT_KEYS.includes(event.key) || isField(event.target)) return;
      if (document.querySelector('dialog[open]')) return;
      const { openId, onOpen, onUnread, onDelete, onHelp } = latest.current;
      event.preventDefault();
      if (event.key === '?') return onHelp();

      const rows = [...document.querySelectorAll<HTMLElement>('[data-email-id]')];
      const focused = document.activeElement?.closest<HTMLElement>('[data-email-id]');
      const current = focused?.dataset.emailId ?? openId;
      if (event.key === 'u') return current ? onUnread(current) : undefined;
      if (event.key === '#') return current ? onDelete(current) : undefined;

      const at = rows.findIndex((row) => row.dataset.emailId === current);
      const next = rows[at < 0 ? 0 : Math.min(rows.length - 1, Math.max(0, at + (event.key === 'j' ? 1 : -1)))];
      if (!next) return;
      const button = next.querySelector<HTMLElement>('[data-open]')!;
      // Where the open email hides the list, go to the next one.
      if (getComputedStyle(button).visibility === 'hidden') onOpen(next.dataset.emailId!);
      else {
        button.focus();
        button.scrollIntoView?.({ block: 'nearest' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);

  return {
    enabled,
    setEnabled: (value: boolean) => {
      localStorage.setItem(OFF_KEY, String(!value));
      setEnabled(value);
    },
  };
}
