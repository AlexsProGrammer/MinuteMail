import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import ExtendMenu from './ExtendMenu';

const state = { verified: true };
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { emailVerified: state.verified } }) }));
vi.mock('../context/ConfigContext', () => ({ useConfig: () => ({ mailEnabled: true }) }));

const open = (inMs: number) => {
  const onExtend = vi.fn();
  render(
    <MemoryRouter>
      <ExtendMenu expiresAt={new Date(Date.now() + inMs).toISOString()} onExtend={onExtend} />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByTitle('Extend time'));
  return onExtend;
};
const option = (name: string) => screen.getByRole('button', { name });
const HOUR = 3_600_000;

describe('ExtendMenu', () => {
  it('offers all five options', () => {
    state.verified = true;
    const onExtend = open(HOUR);
    for (const name of ['+10 min', '+1 hour', '+1 day', '+1 week', '+1 month']) expect(option(name)).toBeEnabled();
    fireEvent.click(option('+1 week'));
    expect(onExtend).toHaveBeenCalledWith('1week');
  });

  it('disables what would pass 90 days, and says why', () => {
    state.verified = true;
    open(89 * 24 * HOUR);
    expect(option('+1 day')).toBeEnabled();
    expect(option('+1 week')).toBeDisabled();
    expect(screen.getByText('An address lasts 90 days from now at most.')).toBeInTheDocument();
  });

  it('disables what would pass 24 hours for unverified users', () => {
    state.verified = false;
    open(HOUR);
    expect(option('+1 hour')).toBeEnabled();
    expect(option('+1 day')).toBeDisabled();
    expect(screen.getByRole('link', { name: 'Verify now' })).toBeInTheDocument();
  });
});
