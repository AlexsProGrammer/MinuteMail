import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import NotificationSettings from './NotificationSettings';
import { loadNotifySettings } from '../utils/notify-settings';

describe('NotificationSettings', () => {
  const requestPermission = vi.fn();
  beforeEach(() => {
    localStorage.clear();
    requestPermission.mockReset().mockResolvedValue('granted');
    vi.stubGlobal('Notification', { permission: 'default', requestPermission });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('asks for permission only after a click, and keeps the choice on the device', async () => {
    render(<NotificationSettings />);
    expect(requestPermission).not.toHaveBeenCalled();
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    expect(screen.getByText(/added to the home screen/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Notify me' }));
    expect(await screen.findByText('Notifications are on')).toBeInTheDocument();
    expect(loadNotifySettings()).toEqual({ enabled: true, sound: false });

    fireEvent.click(screen.getByRole('button', { name: 'Turn off' }));
    expect(loadNotifySettings().enabled).toBe(false);
  });

  it('says how to unblock notifications', async () => {
    requestPermission.mockResolvedValue('denied');
    render(<NotificationSettings />);
    fireEvent.click(screen.getByRole('button', { name: 'Notify me' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('blocked');
    expect(loadNotifySettings().enabled).toBe(false);
  });
});
