/**
 * Every error code the API answers with. The client has a text for each in each
 * language, which a test checks.
 */
export const ERROR_CODES = [
  'account_locked',
  'admin_required',
  'alias_limit',
  'alias_not_found',
  'already_verified',
  'attachment_not_found',
  'cannot_change_self',
  'challenge_expired',
  'delete_self_in_settings',
  'email_in_use',
  'email_not_sent',
  'foreign_origin',
  'internal_error',
  'invalid_cursor',
  'invalid_request',
  'invite_expired',
  'invite_invalid',
  'invite_not_found',
  'invite_other_email',
  'invite_used',
  'last_admin',
  'link_invalid',
  'login_required',
  'mail_disabled',
  'mail_not_found',
  'name_reserved',
  'name_taken',
  'not_found',
  'original_not_kept',
  'own_address',
  'page_not_found',
  'registration_closed',
  'same_email',
  'too_many_codes',
  'too_many_downloads',
  'too_many_emails',
  'too_many_logins',
  'too_many_requests',
  'too_large',
  'two_factor_enabled',
  'two_factor_not_enabled',
  'two_factor_required',
  'two_factor_setup_expired',
  'two_factor_unavailable',
  'unavailable',
  'user_exists',
  'user_not_found',
  'validation',
  'wrong_code',
  'wrong_login',
  'wrong_password',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** For errors that have no code of their own. */
export function codeForStatus(status: number): ErrorCode {
  if (status === 401) return 'login_required';
  if (status === 404) return 'not_found';
  if (status === 413) return 'too_large';
  if (status === 429) return 'too_many_requests';
  if (status === 503) return 'unavailable';
  return status >= 500 ? 'internal_error' : 'invalid_request';
}
