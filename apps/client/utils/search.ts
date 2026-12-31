/** The search and the filters of an inbox. They live in the address of the page, so that "back" works. */
export interface EmailFilters {
  q: string;
  unread: boolean;
  hasAttachments: boolean;
}

export const readFilters = (params: URLSearchParams): EmailFilters => ({
  // The server takes at most this much.
  q: (params.get('q') ?? '').trim().slice(0, 200),
  unread: params.get('unread') === 'true',
  hasAttachments: params.get('hasAttachments') === 'true',
});

/** For the address of the page and for the API. What is off is left out. */
export const filterParams = ({ q, unread, hasAttachments }: EmailFilters): Record<string, string> => ({
  ...(q && { q }),
  ...(unread && { unread: 'true' }),
  ...(hasAttachments && { hasAttachments: 'true' }),
});

export const isFiltering = (filters: EmailFilters) => Object.keys(filterParams(filters)).length > 0;
