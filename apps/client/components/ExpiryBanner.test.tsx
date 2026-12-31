import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import ExpiryBanner from './ExpiryBanner';
import { setServerTime } from '../utils/time';

vi.mock('../context/ConfigContext', () => ({ useConfig: () => ({ aliasGraceHours: 24 }) }));

describe('ExpiryBanner', () => {
  const noop = () => {};
  const banner = (expiredAgo: number) =>
    render(
      <ExpiryBanner
        expiresAt={new Date(Date.now() - expiredAgo).toISOString()}
        onRestore={noop}
        onCreate={noop}
        onGone={noop}
      />
    );

  it('says when the emails will be deleted', () => {
    banner(30 * 60_000);
    expect(screen.getByRole('alert')).toHaveTextContent('Emails will be deleted in 23 h.');
  });

  it('counts with the time of the server, not of the device', () => {
    setServerTime(new Date(Date.now() + 2 * 3_600_000).toISOString());
    banner(30 * 60_000);
    expect(screen.getByRole('alert')).toHaveTextContent('deleted in 21 h.');
    setServerTime(new Date().toISOString());
  });
});
