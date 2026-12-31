import { describe, it, expect } from '@jest/globals';
import { envSchema } from './env.schema';

const required = {
  CLIENT_URL: 'http://localhost:8080',
  DOMAIN: 'mail.test',
  DATABASE_URL: 'postgresql://user:password@localhost:5432/minutemail',
  REDIS_HOST: 'localhost',
  REDIS_PORT: '6379',
  REDIS_PASSWORD: 'secret',
};

const validate = (env: Record<string, string>) => envSchema.validate(env, { allowUnknown: true });

describe('envSchema', () => {
  it('treats empty optional values as not set', () => {
    const optional = [
      'REGISTER', 'ADMIN_EMAIL', 'ADMIN_PASSWORD', 'PORT', 'SMTP_PORT', 'SMTP_HOST',
      'SMTP_MAIL_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM', 'SMTP_INCOMING_PORT',
      'LOG_LEVEL', 'MAIL_MAX_BYTES', 'ALIAS_MAX_EMAILS', 'MAIL_TLS_CERT', 'MAIL_TLS_KEY',
    ];
    const { error, value } = validate({
      ...required,
      ...Object.fromEntries(optional.map((key) => [key, ''])),
    });

    expect(error).toBeUndefined();
    expect(value).toMatchObject({ REGISTER: false, PORT: 3010, SMTP_PORT: 2525 });
  });

  it('names the new variables when SMTP_INCOMING_PORT is still set', () => {
    const { error } = validate({ ...required, SMTP_INCOMING_PORT: '578' });

    expect(error?.message).toContain('SMTP_PUBLIC_PORT');
  });

  it('takes two-factor settings only with a proper key', () => {
    const key = 'ab'.repeat(32);
    expect(validate(required).value).toMatchObject({ ADMIN_REQUIRE_2FA: false });
    expect(validate({ ...required, ENCRYPTION_KEY: '' }).error).toBeUndefined();
    expect(validate({ ...required, ENCRYPTION_KEY: 'short' }).error).toBeDefined();
    expect(validate({ ...required, ADMIN_REQUIRE_2FA: 'true' }).error?.message).toContain('ENCRYPTION_KEY');
    expect(validate({ ...required, ADMIN_REQUIRE_2FA: 'true', ENCRYPTION_KEY: '' }).error).toBeDefined();
    expect(validate({ ...required, ADMIN_REQUIRE_2FA: 'true', ENCRYPTION_KEY: key }).error).toBeUndefined();
  });

  it.each(Object.keys(required))('requires %s', (key) => {
    expect(validate({ ...required, [key]: '' }).error).toBeDefined();
  });
});
