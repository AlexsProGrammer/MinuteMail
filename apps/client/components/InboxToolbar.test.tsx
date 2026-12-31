import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';
import InboxToolbar from './InboxToolbar';

const state = { user: { emailVerified: false }, mailEnabled: true };
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: state.user }) }));
vi.mock('../context/ConfigContext', () => ({ useConfig: () => ({ mailEnabled: state.mailEnabled }) }));
vi.mock('./CircularProgressTimer', () => ({ default: () => null }));

const renderToolbar = (props: { isFull?: boolean; isPaused?: boolean } = {}) => {
  const noop = () => {};
  render(
    <MemoryRouter>
      <InboxToolbar
        aliasAddress="a@example.com"
        expiresAt={new Date().toISOString()}
        onRefresh={noop}
        onDelete={noop}
        onDownload={noop}
        onExtend={noop}
        onTogglePause={noop}
        onSaveNote={noop}
        {...props}
      />
    </MemoryRouter>
  );
};

const openMenu = () => {
  renderToolbar();
  fireEvent.click(screen.getByTitle('Extend time'));
};

describe('InboxToolbar extend menu', () => {
  it('explains the limit to unverified users', () => {
    openMenu();
    expect(screen.getByRole('link', { name: 'Verify now' })).toHaveAttribute('href', '/settings');
  });

  it('says nothing without outgoing mail', () => {
    state.mailEnabled = false;
    openMenu();
    expect(screen.queryByRole('link', { name: 'Verify now' })).not.toBeInTheDocument();
  });
});

describe('InboxToolbar state', () => {
  it('shows a full mailbox', () => {
    renderToolbar({ isFull: true });
    expect(screen.getByText('Mailbox full')).toBeInTheDocument();
  });

  it('explains what pausing does', () => {
    renderToolbar();
    expect(screen.getByRole('button', { name: 'Pause' })).toHaveAttribute(
      'title',
      'New emails are discarded while paused. Senders are not informed.'
    );
  });
});
