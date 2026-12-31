export const LANGUAGES = ['en', 'de'] as const;
export type Language = (typeof LANGUAGES)[number];

/**
 * The language of an email: the one stored in the account, else the one the request
 * asks for. The client sends the language it is shown in as "Accept-Language".
 */
export function mailLanguage(stored?: string | null, acceptLanguage?: string): Language {
  const wanted = [stored, ...(acceptLanguage ?? '').split(',')];
  for (const entry of wanted) {
    const base = entry?.trim().slice(0, 2).toLowerCase();
    if (LANGUAGES.includes(base as Language)) return base as Language;
  }
  return 'en';
}
