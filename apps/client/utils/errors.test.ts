import { describe, it, expect } from 'vitest';
import { errorMessage } from './errors';

const failed = (message: unknown) => ({ response: { data: { message } } });

describe('errorMessage', () => {
  it('uses the message of the API', () => {
    expect(errorMessage(failed('Taken'), 'Fallback')).toBe('Taken');
  });

  it('joins validation errors', () => {
    expect(errorMessage(failed(['too short', 'not an email']), 'Fallback')).toBe('too short, not an email');
  });

  it('falls back without a message', () => {
    expect(errorMessage(new Error('Network Error'), 'Fallback')).toBe('Fallback');
    expect(errorMessage(failed([]), 'Fallback')).toBe('Fallback');
  });
});
