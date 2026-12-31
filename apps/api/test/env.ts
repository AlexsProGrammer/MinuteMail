// Settings of the test run. They are set unconditionally (apart from the two
// overrides), so that a .env file of the developer can never leak into a test.
const databaseUrl =
  process.env.TEST_DATABASE_URL || 'postgresql://test:test@127.0.0.1:55440/minutemail_test';

// The tests delete everything in the database.
if (!new URL(databaseUrl).pathname.endsWith('_test')) {
  throw new Error('The test database name must end in "_test".');
}

Object.assign(process.env, {
  CLIENT_URL: 'http://localhost:3300',
  DOMAIN: 'test.local',
  DATABASE_URL: databaseUrl,
  REDIS_HOST: '127.0.0.1',
  REDIS_PORT: process.env.TEST_REDIS_PORT || '56390',
  REDIS_PASSWORD: 'test',
  REGISTER: 'true',
  PORT: '3310',
  SMTP_PORT: '2626',
  // Empty means "not set": no admin is created and no mail leaves the machine.
  ADMIN_EMAIL: '',
  ADMIN_PASSWORD: '',
  SMTP_HOST: '',
  SMTP_MAIL_PORT: '',
  SMTP_USER: '',
  SMTP_PASS: '',
  SMTP_FROM: '',
  MAIL_MAX_BYTES: '',
  MAIL_MAX_CLIENTS: '',
  MAIL_MAX_CLIENTS_PER_IP: '',
  MAIL_MAX_RECIPIENTS: '',
  ALIAS_MAX_EMAILS: '',
  ALIAS_MAX_BYTES: '',
  MAIL_TLS_CERT: '',
  MAIL_TLS_KEY: '',
  LOG_LEVEL: '',
  CLEANUP_ENABLED: 'true',
  // A key of the tests only.
  ENCRYPTION_KEY: '0123456789abcdef'.repeat(4),
  ADMIN_REQUIRE_2FA: '',
  ALIAS_GRACE_HOURS: '',
  MAX_ALIASES_PER_USER: '',
  // No DNS requests leave the machine; the tests of the check give their own answers.
  SENDER_CHECK: 'false',
  // A privacy page, but no imprint.
  LEGAL_DIR: `${__dirname}/legal`,
});
