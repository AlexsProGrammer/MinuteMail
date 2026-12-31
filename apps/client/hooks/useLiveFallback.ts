import { useEffect, useRef } from 'react';
import { useSocket } from '../context/SocketContext';

const POLL_MS = 60_000;

/**
 * Loads again where live updates may fall short: now and then while there is no
 * connection, and once when the tab becomes visible again.
 */
export function useLiveFallback(reload: () => void) {
  const { connected } = useSocket();
  const latest = useRef(reload);
  useEffect(() => {
    latest.current = reload;
  });

  useEffect(() => {
    if (connected) return;
    const timer = setInterval(() => latest.current(), POLL_MS);
    return () => clearInterval(timer);
  }, [connected]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') latest.current();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
}
