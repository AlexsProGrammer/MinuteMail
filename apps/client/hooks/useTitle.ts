import { useEffect } from 'react';

/** The title of the tab, such as "Dashboard · MinuteMail". */
export function useTitle(page?: string) {
  useEffect(() => {
    document.title = page ? `${page} · MinuteMail` : 'MinuteMail';
  }, [page]);
}
