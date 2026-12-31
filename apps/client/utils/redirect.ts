import { Location } from 'react-router-dom';

/** State of the login and registration pages: where to go once logged in. */
export interface LoginState {
  from?: Partial<Location>;
}

export const afterLogin = (state: unknown): Partial<Location> =>
  (state as LoginState | null)?.from ?? { pathname: '/dashboard' };
