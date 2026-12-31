import { describe, it, expect, vi, afterEach } from 'vitest';
import { AxiosError, InternalAxiosRequestConfig } from 'axios';
import api, { onUnauthorized } from './axios';

// Answers every request with this status, without a network.
const answer = (status: number) => (config: InternalAxiosRequestConfig) =>
  Promise.reject(new AxiosError('failed', undefined, config, null, { status } as any));

describe('api', () => {
  afterEach(() => onUnauthorized(null));

  it('reports an ended session on 401', async () => {
    const handler = vi.fn();
    onUnauthorized(handler);

    await expect(api.get('/aliases', { adapter: answer(401) })).rejects.toThrow();
    expect(handler).toHaveBeenCalledOnce();
  });

  it('ignores a failed login and other errors', async () => {
    const handler = vi.fn();
    onUnauthorized(handler);

    await expect(api.post('/auth/login', {}, { adapter: answer(401) })).rejects.toThrow();
    await expect(api.get('/aliases', { adapter: answer(403) })).rejects.toThrow();
    expect(handler).not.toHaveBeenCalled();
  });
});
