export interface User {
  id: string;
  email: string;
  isMasterAdmin?: boolean;
  emailVerified?: boolean;
  /** Chosen in the settings; null follows the browser. */
  language?: 'en' | 'de' | null;
}

export interface Alias {
  id: string;
  address: string;
  userId?: string;
  createdAt?: string;
  expiresAt: string;
  /** Creation or the last extension. */
  lifetimeStartedAt?: string;
  isPaused?: boolean;
  /** What the owner uses it for. */
  note?: string | null;
  /** Only in the answer for a single alias. */
  isFull?: boolean;
  unreadCount?: number;
  emailCount?: number;
}

/** A result of the search across all addresses. */
export type SearchHit = Email & { aliasAddress: string };

export interface SearchPage {
  items: SearchHit[];
  nextCursor: string | null;
}

/** One page of an inbox, newest first. */
export interface EmailPage {
  items: Email[];
  nextCursor: string | null;
  unreadCount: number;
}

export interface Email {
  id: string;
  aliasId: string;
  sender: string;
  subject: string;
  bodyText?: string;
  bodyHtml?: string;
  receivedAt: string;
  isRead?: boolean;
  sizeBytes?: number;
  /** A one-time code found in the email. */
  code?: string | null;
  /** In lists. */
  attachmentCount?: number;
  /** Only of an opened email. Null if it was not checked. */
  authResult?: AuthResult | null;
  /** Only of an opened email. */
  attachments?: Attachment[];
}

/** What SPF, DKIM and DMARC said, as their result words. */
export interface AuthResult {
  spf: string;
  dkim: string;
  dmarc: string;
  domain?: string;
}

export interface Attachment {
  id: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
}

export interface Invite {
  id: string;
  token: string;
  email?: string;
  expiresAt: string;
  usedAt?: string;
  createdAt: string;
  /** Only in the answer that creates the invite; null without an address. */
  emailSent?: boolean | null;
}

export interface UserProfile {
  id: string;
  email: string;
  isMasterAdmin: boolean;
  emailVerified: boolean;
  createdAt: string;
  pendingEmail: string | null;
  twoFactorEnabled: boolean;
  /** False if the server has no key for it. */
  twoFactorAvailable: boolean;
  /** This admin cannot use the admin area without it. */
  twoFactorRequired: boolean;
  recoveryCodesLeft: number;
}

export type CreateDuration = '10min' | '1hour' | '1day' | '1week';
export type ExtendDuration = '10min' | '1hour' | '1day' | '1week' | '1month';

export interface AdminUser {
  id: string;
  email: string;
  isActive: boolean;
  isMasterAdmin: boolean;
  emailVerified: boolean;
  createdAt: string;
  aliasCount: number;
  emailCount: number;
  storageBytes: number;
}

export interface AdminUserPage {
  items: AdminUser[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminOverview {
  users: number;
  lockedUsers: number;
  admins: number;
  aliases: number;
  emails: number;
  storageBytes: number;
  openInvites: number;
  services: { database: 'ok' | 'issue'; redis: 'ok' | 'issue'; outgoingMail: boolean };
}
