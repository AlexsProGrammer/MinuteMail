import { Location } from 'react-router-dom';

/** State of the login and registration pages: where to go once logged in. */
export interface LoginState {
  from?: Partial<Location>;
  /** The password was accepted already, a code is still missing. */
  twoFactor?: boolean;
}

export const afterLogin = (state: unknown): Partial<Location> =>
  (state as LoginState | null)?.from ?? { pathname: '/dashboard' };
