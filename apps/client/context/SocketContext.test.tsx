import React, { StrictMode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { io } from 'socket.io-client';
import { SocketProvider, useSocket } from './SocketContext';
import { AliasRoomHandlers, useAliasRoom } from '../hooks/useAliasRoom';

vi.mock('socket.io-client', () => ({ io: vi.fn() }));
vi.mock('./AuthContext', () => ({ useAuth: () => ({ user: { id: 'u' } }) }));

function fakeSocket() {
  const listeners = new Map<string, Set<(payload?: unknown) => void>>();
  const socket = {
    connected: false,
    active: true,
    emit: vi.fn(),
    connect: vi.fn(),
    disconnect: vi.fn(),
    on: (event: string, listener: (payload?: unknown) => void) => {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event)!.add(listener);
    },
    off: (event?: string, listener?: (payload?: unknown) => void) => {
      if (!event) listeners.clear();
      else listeners.get(event)?.delete(listener!);
    },
    fire: (event: string, payload?: unknown) => {
      if (event === 'connect') socket.connected = true;
      if (event === 'disconnect') socket.connected = false;
      act(() => listeners.get(event)?.forEach((listener) => listener(payload)));
    },
  };
  return socket;
}

describe('SocketProvider and useAliasRoom', () => {
  let sockets: ReturnType<typeof fakeSocket>[];
  const latest = () => sockets[sockets.length - 1];

  beforeEach(() => {
    sockets = [];
    vi.mocked(io).mockImplementation(() => {
      sockets.push(fakeSocket());
      return latest() as never;
    });
  });

  const handlers = (): AliasRoomHandlers => ({
    onEmail: vi.fn(),
    onEmailsChanged: vi.fn(),
    onAliasChanged: vi.fn(),
    onJoined: vi.fn(),
    onAliasRemoved: vi.fn(),
  });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <StrictMode>
      <SocketProvider>{children}</SocketProvider>
    </StrictMode>
  );
  const render = (first: AliasRoomHandlers) =>
    renderHook(
      (current) => {
        useAliasRoom('a1', current);
        return useSocket();
      },
      { wrapper, initialProps: first },
    );
  const joins = () => latest().emit.mock.calls.filter(([event]) => event === 'join_alias');

  it('keeps one connection, and joins again after each reconnect', () => {
    const first = handlers();
    const { result, unmount } = render(first);
    // StrictMode mounts twice; all but the last connection are closed.
    sockets.slice(0, -1).forEach((socket) => expect(socket.disconnect).toHaveBeenCalled());

    latest().fire('connect');
    expect(result.current.connected).toBe(true);
    expect(joins()).toHaveLength(1);
    act(() => joins()[0][2]({ ok: true }));
    expect(first.onJoined).toHaveBeenCalledTimes(1);

    latest().fire('disconnect');
    expect(result.current.connected).toBe(false);
    latest().fire('connect');
    expect(joins()).toHaveLength(2);

    unmount();
    expect(latest().disconnect).toHaveBeenCalled();
  });

  it('calls the newest handlers without joining again, for its alias only', () => {
    const [old, next] = [handlers(), handlers()];
    const { rerender } = render(old);
    const opened = sockets.length;
    latest().fire('connect');
    rerender(next);

    latest().fire('email_received', { id: '1', aliasId: 'a1' });
    latest().fire('email_received', { id: '2', aliasId: 'other' });

    expect(next.onEmail).toHaveBeenCalledExactlyOnceWith({ id: '1', aliasId: 'a1' });
    expect(old.onEmail).not.toHaveBeenCalled();
    expect(joins()).toHaveLength(1);
    expect(sockets).toHaveLength(opened);
  });
});
