/**
 * Finds the one-time code of a verification email. A wrong code is worse than none,
 * so every doubt ends in "nothing". The result is sensitive: never log it.
 */

/** A code counts only with one of these this close to it. */
const DISTANCE = 80;
const SIGNAL =
  /(?<!\p{L})(codes?|verification|verify|otp|one[- ]time|passcode|pin|security code|bestätigungscode|sicherheitscode|einmalcode|anmeldecode|verifizierungscode)(?!\p{L})/giu;

/** "482913", "123 456", "123-456", or capitals and digits such as "G-482913" and "AB12-CD34". */
const CANDIDATE =
  /(?<![\p{L}\p{N}_#+@=]|\p{N}[.,:/-]|[\p{L}\p{N}]-)(?:\d{3}[ -]\d{3}|\d{4,8}|[A-Z0-9]+(?:-[A-Z0-9]+)?)(?![\p{L}\p{N}_@=]|[.,:/-][\p{L}\p{N}])/gu;

/** The text before a candidate that names it as the code: "your code is: ". */
const INTRODUCES =
  /(?<!\p{L})(\p{L}*code|otp|pin|passcode)(\s+(for|für)\s+[^\n:]{1,40})?(\s+(is|ist|lautet|below|unten))?\s*[:=–-]?\s*$/iu;
/** And the text after it: "482913 is your code". */
const FOLLOWS = /^\s+(is|ist)\s+(your|the|dein|deine|ihr|ihre|der|die|das)\s+[^\n.!?]{0,40}?(code|otp|pin|passcode)/iu;

/** Labels of numbers that are something else. */
const OTHER_NUMBER =
  /(?<!\p{L})(order|invoice|bestell\p{L}*|rechnungs?\p{L}*|auftrags?\p{L}*|kunden\p{L}*|sendungs?\p{L}*|vorgangs?\p{L}*|tracking|shipment|ticket|case|reference|referenz|ref|transaction|account|konto\p{L}*|customer|member|user|phone|telephone|call|tel|telefon|fax|hotline|zip|plz|postcode|postal|promo|discount|coupon|voucher|gift|rabatt|gutschein|aktions)([\s-]*(number|no\.?|nr\.?|nummer|id|code))?(\s+(is|ist|lautet))?\s*[:#.]?\s*$/iu;

const MONTH =
  '(jan(uary|uar)?|feb(ruary|ruar)?|mar(ch)?|märz|apr(il)?|may|mai|june?|juni|july?|juli|aug(ust)?|sep(t(ember)?)?|o[ck]t(ober)?|nov(ember)?|de[cz](ember)?)';
const DATE_BEFORE = new RegExp(`(?<!\\p{L})(${MONTH}\\.?(\\s+\\d{1,2}(st|nd|rd|th)?,?)?|since|seit|copyright|©|\\(c\\))\\s*$`, 'iu');
const DATE_AFTER = new RegExp(`^\\s*(${MONTH})(?!\\p{L})`, 'iu');

const CURRENCY_BEFORE = /(€|\$|£|(?<!\p{L})(eur|usd|gbp|chf))\s*$/iu;
const CURRENCY_AFTER = /^\s*(€|\$|£|(eur|usd|gbp|chf|euro|dollars?)(?!\p{L}))/iu;

interface Candidate {
  value: string;
  /** Named as the code by the words next to it. */
  direct: boolean;
}

function isSomethingElse(value: string, before: string, after: string): boolean {
  if (OTHER_NUMBER.test(before)) return true;
  if (CURRENCY_BEFORE.test(before) || CURRENCY_AFTER.test(after)) return true;
  // Part of a longer phone number written in groups.
  if (/(\+\d[\d ()/-]*|\d[ )/]+)$/.test(before) || /^ \d{2,}/.test(after)) return true;
  if (/^(19|20)\d\d$/.test(value) && (DATE_BEFORE.test(before) || DATE_AFTER.test(after))) return true;
  // A postcode: "10115 Berlin" on an address line, or "CA 94103".
  if (/^\d{5}$/.test(value)) {
    if (/(^|[,\n|·•])\s*(D-)?$/.test(before) && /^ \p{Lu}\p{Ll}+/u.test(after)) return true;
    if (/(?<!\p{L})[A-Z]{2} $/u.test(before)) return true;
  }
  return false;
}

/** The candidate as it is typed in, or null if it cannot be a code. */
function normalize(match: string): string | null {
  if (/^\d{3}[ -]\d{3}$/.test(match)) return match.replace(/[ -]/, '');
  if (/^\d+$/.test(match)) return match.length >= 4 && match.length <= 8 ? match : null;
  const characters = match.replace('-', '');
  // Letters only is a word, digits only with a dash is a number of another kind.
  const mixed = /[A-Z]/.test(characters) && /\d/.test(characters);
  return mixed && characters.length >= 6 && characters.length <= 10 ? match : null;
}

function search(input: string): Candidate[] {
  const text = input
    .replace(/[\u200b-\u200d\u2060\ufeff\u00ad]/g, '')
    .replace(/[^\S\n]+/g, ' ')
    // Addresses hold numbers and the word "verify", neither of which means anything.
    .replace(/(https?:\/\/|www\.)[^\s\]>)]+|[\w.+-]+@[\w-]+\.[\w.-]+/gi, ' | ');

  const signals = Array.from(text.matchAll(SIGNAL), (match) => ({
    start: match.index!,
    end: match.index! + match[0].length,
  }));
  const found: Candidate[] = [];
  for (const match of text.matchAll(CANDIDATE)) {
    const value = normalize(match[0]);
    if (!value) continue;
    const start = match.index!;
    const end = start + match[0].length;
    const near = signals.some((signal) => signal.start - end <= DISTANCE && start - signal.end <= DISTANCE);
    if (!near) continue;
    const before = text.slice(Math.max(0, start - 100), start);
    const after = text.slice(end, end + 80);
    if (isSomethingElse(value, before, after)) continue;
    found.push({ value, direct: INTRODUCES.test(before) || FOLLOWS.test(after) });
  }
  return found;
}

/** The code, or null if there is none or if two are equally likely. */
function choose(candidates: Candidate[]): string | null | undefined {
  if (candidates.length === 0) return undefined;
  const direct = candidates.filter((candidate) => candidate.direct);
  const values = new Set((direct.length ? direct : candidates).map((candidate) => candidate.value));
  return values.size === 1 ? [...values][0] : null;
}

export function detectCode({ subject, text }: { subject?: string; text?: string }): string | null {
  const inSubject = choose(search(subject ?? ''));
  if (inSubject !== undefined) return inSubject;
  // Very long emails are not the ones that carry a code.
  return choose(search((text ?? '').slice(0, 20_000))) ?? null;
}
