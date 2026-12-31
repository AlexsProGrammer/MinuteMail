import { describe, it, expect, beforeEach } from 'vitest';
import { setPageTitle, setUnreadTotal } from './title';

describe('title and favicon', () => {
  beforeEach(() => {
    document.head.innerHTML = '<link rel="icon" href="/favicon.svg">';
    setPageTitle();
    setUnreadTotal(0);
  });
  const icon = () => document.querySelector('link')!.getAttribute('href');

  it('shows the unread count and the dot, also on another page', () => {
    setUnreadTotal(2);
    expect(document.title).toBe('(2) MinuteMail');
    expect(icon()).toBe('/favicon-unread.svg');
    setPageTitle('Settings');
    expect(document.title).toBe('(2) Settings · MinuteMail');
    setUnreadTotal(0);
    expect(document.title).toBe('Settings · MinuteMail');
    expect(icon()).toBe('/favicon.svg');
  });
});
