import { Request } from 'express';

/** The logged-in user of a request or socket. */
export interface RequestUser {
  id: string;
  email: string;
  isMasterAdmin: boolean;
  emailVerified: boolean;
  /** Null if none was chosen. */
  language: string | null;
}

export type AuthenticatedRequest = Request & { user: RequestUser; sessionId: string };
