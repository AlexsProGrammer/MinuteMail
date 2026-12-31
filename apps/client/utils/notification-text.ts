import { senderName } from './sender';
import i18n from '../i18n';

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
  const name = senderName(sender) || i18n.t('notify.unknownSender');
  return hasCode
    ? { title: i18n.t('notify.codeFrom', { name }), body: i18n.t('notify.openToCopy') }
    : { title: name, body: subject || i18n.t('common.noSubject') };
}
