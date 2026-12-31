import { useEffect } from 'react';
import { setPageTitle } from '../utils/title';

/** The title of the tab, such as "Dashboard · MinuteMail". */
export function useTitle(page?: string) {
  useEffect(() => setPageTitle(page), [page]);
}
