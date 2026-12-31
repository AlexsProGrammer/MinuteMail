import { senderName } from './sender';

/** The "new_email" event. */
export interface EmailNotice {
  id: string;
  aliasId: string;
  sender: string;
  /** Null if the email holds a code. */
  subject: string | null;
  hasCode: boolean;
}

/** Never the code: notifications can appear on a locked screen. */
export function notificationText({ sender, subject, hasCode }: EmailNotice) {
  const name = senderName(sender) || 'unknown sender';
  return hasCode
    ? { title: `Code from ${name}`, body: 'Open MinuteMail to copy it.' }
    : { title: name, body: subject || '(no subject)' };
}
