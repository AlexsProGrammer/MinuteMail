import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { useSocket } from '../context/SocketContext';
import { Alias } from '../types';
import { OPEN_MESSAGE, canNotify, showNotification } from '../utils/desktop-notification';
import { EmailNotice, notificationText } from '../utils/notification-text';
import { loadNotifySettings } from '../utils/notify-settings';
import { playSound, unlockSound } from '../utils/sound';
import { createElection } from '../utils/tab-election';
import { setUnreadTotal } from '../utils/title';

/**
 * Makes new emails noticeable from anywhere in the app: the unread count in the
 * title and on the favicon, desktop notifications and the sound.
 */
const LiveNotices: React.FC = () => {
  const { socket } = useSocket();
  const navigate = useNavigate();
  // A new "navigate" on every route must not subscribe again.
  const go = useRef(navigate);
  useEffect(() => {
    go.current = navigate;
  });

  useEffect(() => {
    const unread = new Map<string, number>();
    const show = () => setUnreadTotal([...unread.values()].reduce((sum, count) => sum + count, 0));
    const changed = (alias: Alias) => {
      unread.set(alias.id, alias.unreadCount ?? 0);
      show();
    };
    const removed = ({ id }: { id: string }) => {
      unread.delete(id);
      show();
    };
    let isActive = true;
    const load = async () => {
      try {
        const { data } = await api.get<Alias[]>('/aliases');
        if (!isActive) return;
        unread.clear();
        data.forEach((alias) => unread.set(alias.id, alias.unreadCount ?? 0));
        show();
      } catch {
        // The pages report failures; the count is only a help.
      }
    };

    void load();
    socket?.on('connect', load);
    socket?.on('alias_changed', changed);
    socket?.on('alias_removed', removed);
    return () => {
      isActive = false;
      socket?.off('connect', load);
      socket?.off('alias_changed', changed);
      socket?.off('alias_removed', removed);
      setUnreadTotal(0);
    };
  }, [socket]);

  useEffect(() => {
    if (!socket) return;
    const election = createElection();
    let isActive = true;
    const announce = async (notice: EmailNotice) => {
      const isMine = await election.claim(notice.id, !document.hidden);
      if (!isMine || !isActive) return;
      const { enabled, sound } = loadNotifySettings();
      if (sound) playSound();
      if (!enabled || !document.hidden || !canNotify() || Notification.permission !== 'granted') return;
      const path = `/inbox/${notice.aliasId}/${notice.id}`;
      await showNotification(notificationText(notice), notice.id, path, () => go.current(path));
    };
    socket.on('new_email', announce);
    return () => {
      isActive = false;
      socket.off('new_email', announce);
      election.close();
    };
  }, [socket]);

  useEffect(() => {
    const unlock = () => {
      if (loadNotifySettings().sound) unlockSound();
    };
    const message = ({ data }: MessageEvent) => {
      if (data?.type === OPEN_MESSAGE) go.current(data.path);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    navigator.serviceWorker?.addEventListener('message', message);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      navigator.serviceWorker?.removeEventListener('message', message);
    };
  }, []);

  return null;
};

export default LiveNotices;
