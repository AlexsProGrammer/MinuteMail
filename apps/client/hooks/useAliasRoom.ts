import { useEffect, useRef } from 'react';
import { useSocket } from '../context/SocketContext';
import { Alias, Email } from '../types';

export interface EmailsChanged {
  aliasId: string;
  ids: string[];
  change: 'read' | 'unread' | 'deleted' | 'restored';
}

export interface AliasRoomHandlers {
  onEmail: (email: Email) => void;
  onEmailsChanged: (event: EmailsChanged) => void;
  onAliasChanged: (alias: Alias) => void;
  /** Deleted, here or elsewhere. */
  onAliasRemoved: () => void;
  /** After every join: events may have been missed before it. */
  onJoined: () => void;
}

/** Listens for what happens to one alias. */
export function useAliasRoom(aliasId: string, handlers: AliasRoomHandlers) {
  const { socket } = useSocket();
  // New handlers on every render must not join the room again.
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });

  useEffect(() => {
    if (!socket) return;
    const join = () =>
      socket.emit('join_alias', { aliasId }, ({ ok }: { ok: boolean }) => {
        if (ok) latest.current.onJoined();
      });
    const email = (entry: Email) => {
      if (entry.aliasId === aliasId) latest.current.onEmail(entry);
    };
    const emailsChanged = (event: EmailsChanged) => {
      if (event.aliasId === aliasId) latest.current.onEmailsChanged(event);
    };
    const aliasChanged = (alias: Alias) => {
      if (alias.id === aliasId) latest.current.onAliasChanged(alias);
    };

    const aliasRemoved = ({ id }: { id: string }) => {
      if (id === aliasId) latest.current.onAliasRemoved();
    };

    // The server forgets the rooms of a lost connection, so every connection joins.
    socket.on('connect', join);
    socket.on('email_received', email);
    socket.on('emails_changed', emailsChanged);
    socket.on('alias_changed', aliasChanged);
    socket.on('alias_removed', aliasRemoved);
    if (socket.connected) join();

    return () => {
      socket.off('connect', join);
      socket.off('email_received', email);
      socket.off('emails_changed', emailsChanged);
      socket.off('alias_changed', aliasChanged);
      socket.off('alias_removed', aliasRemoved);
      if (socket.connected) socket.emit('leave_alias', { aliasId });
    };
  }, [socket, aliasId]);
}
