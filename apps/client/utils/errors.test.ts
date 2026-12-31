import { describe, it, expect } from 'vitest';
import { errorMessage } from './errors';

const failed = (data: object) => ({ response: { data } });

describe('errorMessage', () => {
  it('translates the code of the API, with its values', () => {
    expect(errorMessage(failed({ code: 'name_taken' }), 'Fallback')).toBe('This name is already taken');
    expect(errorMessage(failed({ code: 'alias_limit', max: 5 }), 'Fallback')).toContain('limit of 5 addresses');
    expect(errorMessage(failed({ code: 'too_many_emails', retryAfter: 300 }), 'Fallback')).toContain('5 minutes');
  });

  it('joins validation errors', () => {
    const errors = [
      { field: 'password', rule: 'minLength' },
      { field: 'email', rule: 'isEmail' },
    ];
    expect(errorMessage(failed({ code: 'validation', errors }), 'Fallback')).toBe(
      'The password is too short, Please enter a valid email address',
    );
  });

  it('falls back without a known code', () => {
    expect(errorMessage(new Error('Network Error'), 'Fallback')).toBe('Fallback');
    expect(errorMessage(failed({ code: 'new_code' }), 'Fallback')).toBe('Fallback');
    expect(errorMessage(failed({ code: 'validation', errors: [] }), 'Fallback')).toBe('Fallback');
  });
});
