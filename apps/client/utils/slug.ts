import i18n from '../i18n';

/** The rules of the server for a chosen name, so that they show at once. */
export const SLUG_MIN = 3;
export const SLUG_MAX = 20;

export function slugProblem(slug: string): string | null {
  if (!/^[a-z0-9._-]+$/.test(slug)) return i18n.t('slug.characters');
  if (slug.length < SLUG_MIN) return i18n.t('slug.min', { n: SLUG_MIN });
  if (slug.length > SLUG_MAX) return i18n.t('slug.max', { n: SLUG_MAX });
  if (slug.startsWith('.') || slug.endsWith('.') || slug.includes('..')) {
    return i18n.t('slug.dots');
  }
  return null;
}
