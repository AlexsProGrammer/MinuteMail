import { Email } from '../types';

/** The loaded part of an inbox. */
export interface EmailListState {
  items: Email[];
  /** Null once everything older is loaded. */
  nextCursor: string | null;
}

/** The order of the server: newest first, and by ID within the same time. */
export const newestFirst = (a: Email, b: Email) =>
  b.receivedAt.localeCompare(a.receivedAt) || b.id.localeCompare(a.id);

/** Adds entries, replacing those with the same ID, so that nothing appears twice. */
export function mergeById(current: Email[], added: Email[]): Email[] {
  const byId = new Map(current.map((email) => [email.id, email]));
  for (const email of added) byId.set(email.id, { ...byId.get(email.id), ...email });
  return [...byId.values()].sort(newestFirst);
}

/**
 * Brings the list up to date with a freshly loaded first page.
 * "known" holds the IDs that were in the list when the page was requested: the
 * server decides about those, while later additions are newer than its answer.
 */
export function applyFirstPage(
  current: EmailListState,
  page: EmailListState,
  known: Set<string>,
): EmailListState {
  const inPage = new Set(page.items.map((email) => email.id));
  const last = page.nextCursor ? page.items[page.items.length - 1] : undefined;
  // Without a common entry, more than a page arrived and there is a gap to the old list.
  const connected = page.items.some((email) => known.has(email.id));

  const kept = current.items.filter((email) => {
    if (inPage.has(email.id)) return false;
    const covered = !last || newestFirst(email, last) < 0;
    return covered ? !known.has(email.id) : connected;
  });
  const hasOlder = !!last && kept.some((email) => newestFirst(email, last) > 0);

  return {
    items: mergeById(kept, page.items),
    nextCursor: hasOlder ? current.nextCursor : page.nextCursor,
  };
}
