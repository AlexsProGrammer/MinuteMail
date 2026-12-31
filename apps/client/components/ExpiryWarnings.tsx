import React, { useCallback, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useSocket } from '../context/SocketContext';
import { Alias } from '../types';
import { errorMessage } from '../utils/errors';
import { now, roughly } from '../utils/time';
import Button from './Button';
import i18n from '../i18n';

const MINUTE = 60_000;
/** How long before the end to warn. Addresses of 10 minutes get a shorter notice. */
export const warningMs = ({ createdAt, expiresAt }: Alias) =>
  createdAt && new Date(expiresAt).getTime() - new Date(createdAt).getTime() <= 10 * MINUTE + 1000
    ? 2 * MINUTE
    : 5 * MINUTE;

const CHECK_MS = 5000;

/** Warns about addresses that expire soon, wherever in the app the user is. */
const ExpiryWarnings: React.FC = () => {
  const { socket } = useSocket();
  const aliases = useRef(new Map<string, Alias>());
  /** The expiry date each alias was warned about, so that dismissing lasts. */
  const warned = useRef(new Map<string, string>());

  const withdraw = useCallback((id: string) => {
    if (!warned.current.delete(id)) return;
    toast.dismiss(`expiry-${id}`);
  }, []);

  const extend = useCallback(
    async (id: string) => {
      try {
        const { data } = await api.patch<Alias>(`/aliases/${id}/extend`, { duration: '1hour' });
        aliases.current.set(id, data);
        withdraw(id);
      } catch (error) {
        toast.error(errorMessage(error, i18n.t('extend.failed')));
      }
    },
    [withdraw],
  );

  const check = useCallback(() => {
    for (const alias of aliases.current.values()) {
      const left = new Date(alias.expiresAt).getTime() - now();
      if (left <= 0 || left > warningMs(alias)) {
        withdraw(alias.id);
        continue;
      }
      if (warned.current.get(alias.id) === alias.expiresAt) continue;
      warned.current.set(alias.id, alias.expiresAt);
      toast(
        (shown) => (
          <span className="flex items-center gap-3">
            <span className="break-all">
              {i18n.t('warnings.expires', { address: alias.address, time: roughly(left) })}
            </span>
            <Button size="sm" variant="outline" onClick={() => extend(alias.id)}>
              {i18n.t('extend.1hour')}
            </Button>
            <button aria-label={i18n.t('common.dismiss')} onClick={() => toast.dismiss(shown.id)}>
              ×
            </button>
          </span>
        ),
        { id: `expiry-${alias.id}`, duration: left },
      );
    }
  }, [withdraw, extend]);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get<Alias[]>('/aliases');
      aliases.current = new Map(data.map((alias) => [alias.id, alias]));
      check();
    } catch {
      // The pages report failures; a warning is only a help.
    }
  }, [check]);

  useEffect(() => {
    load();
    const timer = setInterval(check, CHECK_MS);
    const shown = warned.current;
    return () => {
      clearInterval(timer);
      for (const id of [...shown.keys()]) withdraw(id);
    };
  }, [load, check, withdraw]);

  useEffect(() => {
    if (!socket) return;
    const changed = (alias: Alias) => {
      aliases.current.set(alias.id, alias);
      check();
    };
    const removed = ({ id }: { id: string }) => {
      aliases.current.delete(id);
      withdraw(id);
    };
    socket.on('connect', load);
    socket.on('alias_changed', changed);
    socket.on('alias_removed', removed);
    return () => {
      socket.off('connect', load);
      socket.off('alias_changed', changed);
      socket.off('alias_removed', removed);
    };
  }, [socket, load, check, withdraw]);

  return null;
};

export default ExpiryWarnings;
