/** The rules of the server for a chosen name, so that they show at once. */
export const SLUG_MIN = 3;
export const SLUG_MAX = 20;

export function slugProblem(slug: string): string | null {
  if (!/^[a-z0-9._-]+$/.test(slug)) return 'Only letters, numbers, dots, dashes, and underscores';
  if (slug.length < SLUG_MIN) return `At least ${SLUG_MIN} characters`;
  if (slug.length > SLUG_MAX) return `At most ${SLUG_MAX} characters`;
  if (slug.startsWith('.') || slug.endsWith('.') || slug.includes('..')) {
    return 'No dot at the start or end, and no two in a row';
  }
  return null;
}
