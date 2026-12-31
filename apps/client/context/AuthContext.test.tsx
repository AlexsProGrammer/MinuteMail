import React from 'react';
import { render, screen, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuthProvider, useAuth } from './AuthContext';
import api, { onUnauthorized } from '../api/axios';

vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn() },
  onUnauthorized: vi.fn(),
}));

const TestComponent = () => {
  const { user, login, logout } = useAuth();
  return (
    <div>
      <div data-testid="user-email">{user?.email || 'No User'}</div>
      <button onClick={() => login('test@example.com', 'password')}>Login</button>
      <button onClick={logout}>Logout</button>
    </div>
  );
};

const renderProvider = () =>
  render(
    <AuthProvider>
      <TestComponent />
    </AuthProvider>
  );

const email = () => screen.getByTestId('user-email');

describe('AuthContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    (api.get as any).mockResolvedValue({ data: { user: null } });
  });

  it('starts without a user and removes what earlier versions stored', async () => {
    localStorage.setItem('token', 'old-token');
    localStorage.setItem('guest_alias', '{}');
    renderProvider();

    await waitFor(() => expect(email()).toHaveTextContent('No User'));
    expect(api.get).toHaveBeenCalledWith('/auth/me');
    expect(localStorage.length).toBe(0);
  });

  it('logs in without storing anything', async () => {
    (api.post as any).mockResolvedValue({ data: { user: { id: '1', email: 'test@example.com' } } });
    renderProvider();

    await act(async () => (await screen.findByText('Login')).click());

    expect(api.post).toHaveBeenCalledWith('/auth/login', { email: 'test@example.com', password: 'password' });
    expect(email()).toHaveTextContent('test@example.com');
    expect(localStorage.length).toBe(0);
  });

  it('forgets the user when the session ends', async () => {
    (api.get as any).mockResolvedValue({ data: { user: { id: '2', email: 'stored@example.com' } } });
    renderProvider();
    await waitFor(() => expect(email()).toHaveTextContent('stored@example.com'));

    const handler = (onUnauthorized as any).mock.calls.at(-1)[0];
    act(() => handler());

    expect(email()).toHaveTextContent('No User');
  });

  it('logs out on the server', async () => {
    (api.get as any).mockResolvedValue({ data: { user: { id: '1', email: 'user@example.com' } } });
    (api.post as any).mockResolvedValue({});
    renderProvider();
    await waitFor(() => expect(email()).toHaveTextContent('user@example.com'));

    await act(async () => screen.getByText('Logout').click());

    expect(api.post).toHaveBeenCalledWith('/auth/logout');
    expect(email()).toHaveTextContent('No User');
  });
});
