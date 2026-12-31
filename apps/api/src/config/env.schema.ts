import * as Joi from 'joi';

// Docker Compose passes unset variables as empty strings, so "" means "not set".
const optional = () => Joi.string().empty('');
const port = (fallback: number) => Joi.number().port().empty('').default(fallback);

// Limits of the mail server, and the values they have if not set.
export const MAIL_DEFAULTS = {
  MAIL_MAX_BYTES: 10 * 1024 * 1024,
  MAIL_MAX_CLIENTS: 50,
  MAIL_MAX_CLIENTS_PER_IP: 10,
  MAIL_MAX_RECIPIENTS: 20,
  ALIAS_MAX_EMAILS: 500,
  ALIAS_MAX_BYTES: 50 * 1024 * 1024,
};

export const ALIAS_GRACE_HOURS_DEFAULT = 24;
// Active and expired addresses of one account.
export const MAX_ALIASES_PER_USER_DEFAULT = 50;

const limit = (key: keyof typeof MAIL_DEFAULTS) =>
  Joi.number().integer().min(1).empty('').default(MAIL_DEFAULTS[key]);

export const envSchema = Joi.object({
  CLIENT_URL: Joi.string().uri().required(),
  DOMAIN: Joi.string().required(),
  DATABASE_URL: Joi.string().uri({ scheme: ['postgresql', 'postgres'] }).required(),
  REDIS_HOST: Joi.string().required(),
  REDIS_PORT: Joi.number().port().required(),
  REDIS_PASSWORD: Joi.string().required(),
  REGISTER: Joi.boolean().empty('').default(false),
  ADMIN_EMAIL: optional().email({ tlds: false }),
  ADMIN_PASSWORD: optional().min(10).max(72, 'utf8'), // bcrypt ignores the rest
  PORT: port(3010),
  SMTP_PORT: port(2525),
  MAIL_MAX_BYTES: limit('MAIL_MAX_BYTES'),
  MAIL_MAX_CLIENTS: limit('MAIL_MAX_CLIENTS'),
  MAIL_MAX_CLIENTS_PER_IP: limit('MAIL_MAX_CLIENTS_PER_IP'),
  MAIL_MAX_RECIPIENTS: limit('MAIL_MAX_RECIPIENTS'),
  ALIAS_MAX_EMAILS: limit('ALIAS_MAX_EMAILS'),
  ALIAS_MAX_BYTES: limit('ALIAS_MAX_BYTES'),
  MAX_ALIASES_PER_USER: Joi.number().integer().min(1).empty('').default(MAX_ALIASES_PER_USER_DEFAULT),
  // How long an expired address and its emails can still be read and restored.
  ALIAS_GRACE_HOURS: Joi.number().integer().min(0).empty('').default(ALIAS_GRACE_HOURS_DEFAULT),
  // Removes expired addresses and old invites for good. Off until the operator says so.
  CLEANUP_ENABLED: Joi.boolean().empty('').default(false),
  // Checks SPF, DKIM and DMARC of incoming mail, which asks DNS servers.
  SENDER_CHECK: Joi.boolean().empty('').default(true),
  // Admins cannot use the admin area until they have set up two-factor login.
  ADMIN_REQUIRE_2FA: Joi.boolean().empty('').default(false),
  // 32 random bytes as 64 hex digits, which encrypt the secrets of two-factor login.
  // Without it, two-factor login cannot be set up.
  ENCRYPTION_KEY: optional()
    .hex()
    .length(64)
    .when('ADMIN_REQUIRE_2FA', { is: Joi.valid(true).required(), then: Joi.required() }),
  // Folder with privacy.md and imprint.md.
  LEGAL_DIR: optional(),
  SMTP_HOST: optional(),
  SMTP_MAIL_PORT: Joi.number().port().empty(''),
  SMTP_USER: optional(),
  SMTP_PASS: optional(),
  SMTP_FROM: optional(),
  // debug adds addresses and error details to the log.
  LOG_LEVEL: Joi.string().valid('log', 'debug').empty('').default('log'),
  // A certificate for STARTTLS on incoming mail. Without it a self-signed one is used.
  MAIL_TLS_CERT: optional(),
  MAIL_TLS_KEY: optional(),
  SMTP_INCOMING_PORT: optional().forbidden().messages({
    'any.unknown':
      'SMTP_INCOMING_PORT is no longer used. Remove it, and use SMTP_PORT for the internal port ' +
      '(default 2525) or SMTP_PUBLIC_PORT for the published port (default 25).',
  }),
}).and('MAIL_TLS_CERT', 'MAIL_TLS_KEY');
