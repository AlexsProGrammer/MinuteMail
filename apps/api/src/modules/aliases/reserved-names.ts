// Names that could be used to impersonate the operator of the domain, e.g. to
// obtain TLS certificates (admin@, hostmaster@, ...) or to receive abuse reports.
const RESERVED_NAMES = new Set([
  'admin',
  'administrator',
  'webmaster',
  'hostmaster',
  'postmaster',
  'abuse',
  'security',
  'root',
  'noreply',
  'no-reply',
  'support',
  'info',
  'billing',
  'contact',
  'mailer-daemon',
  'ssl-admin',
  'ssladmin',
  'ssladministrator',
  'sslwebmaster',
  'sysadmin',
  'is',
  'it',
  'mis',
]);

export const isReservedName = (slug: string): boolean => RESERVED_NAMES.has(slug.toLowerCase());
