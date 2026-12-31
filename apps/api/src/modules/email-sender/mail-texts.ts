import { Language } from '../../common/language';

/**
 * The emails of the app. "{0}" and "{1}" stand for the values of an email, a line
 * that is only such a value in "links" becomes a link.
 */
const en = {
  emailChange: {
    subject: 'Confirm your new email address',
    lines: [
      'Click the link below to use this address for your MinuteMail account:',
      '{0}',
      'This link will expire in 24 hours. If you did not ask for this, ignore this email.',
    ],
  },
  emailChanged: {
    subject: 'Your email address was changed',
    lines: [
      'The address of your MinuteMail account was changed to {0}.',
      'If that was not you, contact the administrator of the service.',
    ],
  },
  alreadyRegistered: {
    subject: 'You already have an account',
    lines: [
      'Someone tried to register on MinuteMail with this address, which already has an account.',
      'If that was you, log in here: {0}',
      'Forgot your password? {1}',
      'Otherwise you can ignore this email.',
    ],
  },
  verification: {
    subject: 'Verify your email address',
    lines: ['Click the link below to verify your email address:', '{0}', 'This link will expire in 24 hours.'],
  },
  invite: {
    subject: 'You have been invited to MinuteMail',
    lines: [
      'You have been invited to create an account on MinuteMail.',
      'Click the link below to register:',
      '{0}',
      'This invitation will expire in 7 days.',
    ],
  },
  passwordReset: {
    subject: 'Reset your password',
    lines: ['Click the link below to reset your password:', '{0}', 'This link will expire in 1 hour.'],
  },
};

export type MailKind = keyof typeof en;

const de: typeof en = {
  emailChange: {
    subject: 'Bestätige deine neue E-Mail-Adresse',
    lines: [
      'Klicke auf den folgenden Link, um diese Adresse für dein MinuteMail-Konto zu verwenden:',
      '{0}',
      'Der Link ist 24 Stunden gültig. Falls du das nicht angefordert hast, ignoriere diese E-Mail.',
    ],
  },
  emailChanged: {
    subject: 'Deine E-Mail-Adresse wurde geändert',
    lines: [
      'Die Adresse deines MinuteMail-Kontos wurde in {0} geändert.',
      'Falls du das nicht warst, wende dich an die Administration des Dienstes.',
    ],
  },
  alreadyRegistered: {
    subject: 'Du hast bereits ein Konto',
    lines: [
      'Jemand hat versucht, sich mit dieser Adresse bei MinuteMail zu registrieren. Für sie gibt es schon ein Konto.',
      'Falls du das warst, melde dich hier an: {0}',
      'Passwort vergessen? {1}',
      'Andernfalls kannst du diese E-Mail ignorieren.',
    ],
  },
  verification: {
    subject: 'Bestätige deine E-Mail-Adresse',
    lines: [
      'Klicke auf den folgenden Link, um deine E-Mail-Adresse zu bestätigen:',
      '{0}',
      'Der Link ist 24 Stunden gültig.',
    ],
  },
  invite: {
    subject: 'Du wurdest zu MinuteMail eingeladen',
    lines: [
      'Du wurdest eingeladen, ein Konto bei MinuteMail anzulegen.',
      'Klicke auf den folgenden Link, um dich zu registrieren:',
      '{0}',
      'Die Einladung ist 7 Tage gültig.',
    ],
  },
  passwordReset: {
    subject: 'Setze dein Passwort zurück',
    lines: [
      'Klicke auf den folgenden Link, um dein Passwort zurückzusetzen:',
      '{0}',
      'Der Link ist 1 Stunde gültig.',
    ],
  },
};

export const MAIL_TEXTS: Record<Language, typeof en> = { en, de };

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/** The content of an email as HTML. Values are escaped, addresses of the app become links. */
export function renderMail(kind: MailKind, language: Language, values: string[]) {
  const value = (index: number) => {
    const text = escapeHtml(values[index]);
    return /^https?:\/\//.test(values[index]) ? `<a href="${text}">${text}</a>` : text;
  };
  return MAIL_TEXTS[language][kind].lines
    .map((line) => `<p>${line.replace(/\{(\d)\}/g, (_, index) => value(Number(index)))}</p>`)
    .join('\n');
}
