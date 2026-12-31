import { describe, it, expect } from 'vitest';
import { notificationText } from './notification-text';

const notice = { id: 'e', aliasId: 'a', sender: '"GitHub" <noreply@github.com>', subject: 'Hello', hasCode: false };

describe('notificationText', () => {
  it('names the sender and the subject', () => {
    expect(notificationText(notice)).toEqual({ title: 'GitHub', body: 'Hello' });
  });

  it('only says that there is a code', () => {
    expect(notificationText({ ...notice, subject: null, hasCode: true })).toEqual({
      title: 'Code from GitHub',
      body: 'Open MinuteMail to copy it.',
    });
  });
});
