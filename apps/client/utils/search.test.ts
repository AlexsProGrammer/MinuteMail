import { describe, it, expect } from 'vitest';
import { filterParams, isFiltering, readFilters } from './search';

describe('search in the address of the page', () => {
  it('is read back as it was written', () => {
    const filters = { q: 'a & b%', unread: true, hasAttachments: false };
    expect(readFilters(new URLSearchParams(filterParams(filters)))).toEqual(filters);
  });

  it('leaves out what is off', () => {
    const none = readFilters(new URLSearchParams('q=%20%20&unread=no'));
    expect(none).toEqual({ q: '', unread: false, hasAttachments: false });
    expect(filterParams(none)).toEqual({});
    expect(isFiltering(none)).toBe(false);
  });
});
