import { describe, it, expect } from 'vitest';
import { applyFirstPage, mergeById } from './inbox';
import { Email } from '../types';

const email = (id: number): Email => ({
  id: `e${String(id).padStart(3, '0')}`,
  aliasId: 'a',
  sender: 's',
  subject: '',
  receivedAt: new Date(id * 1000).toISOString(),
});
const range = (from: number, to: number) => Array.from({ length: from - to + 1 }, (_, i) => email(from - i));
const ids = (items: Email[]) => items.map((item) => item.id);
const known = (items: Email[]) => new Set(ids(items));

describe('mergeById', () => {
  it('adds nothing twice and keeps the order', () => {
    expect(ids(mergeById(range(2, 1), [email(3), email(2)]))).toEqual(['e003', 'e002', 'e001']);
  });
});

describe('applyFirstPage', () => {
  it('keeps the older pages and their cursor', () => {
    const current = { items: range(100, 1), nextCursor: null };
    const next = applyFirstPage(current, { items: range(102, 53), nextCursor: 'c' }, known(current.items));
    expect(ids(next.items)).toEqual(ids(range(102, 1)));
    expect(next.nextCursor).toBeNull();
  });

  it('drops what was deleted meanwhile, but not what arrived after the request', () => {
    const before = [email(3), email(2), email(1)];
    const current = { items: [email(4), ...before], nextCursor: null };
    const next = applyFirstPage(current, { items: [email(3), email(1)], nextCursor: null }, known(before));
    expect(ids(next.items)).toEqual(['e004', 'e003', 'e001']);
  });

  it('starts over if more than a page is new', () => {
    const current = { items: range(50, 1), nextCursor: null };
    const next = applyFirstPage(current, { items: range(200, 151), nextCursor: 'c' }, known(current.items));
    expect(ids(next.items)).toEqual(ids(range(200, 151)));
    expect(next.nextCursor).toBe('c');
  });
});
