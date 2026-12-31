import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from './AuthContext';

interface SocketState {
  socket: Socket | null;
  /** While false, pages ask the server themselves now and then. */
  connected: boolean;
}

const SocketContext = createContext<SocketState>({ socket: null, connected: false });

const RETRY_MS = 5000;
/**
 * An attempt that is closed before it is open, without an error, is only given up
 * after this time. The library's own 20 seconds are too long to stay offline.
 */
const CONNECT_TIMEOUT_MS = 8000;

/** One connection for the whole app, as long as somebody is logged in. */
export const SocketProvider = ({ children }: { children: ReactNode }) => {
  const userId = useAuth().user?.id;
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!userId) return;
    const connection = io({
      // Polling is only the way out where WebSockets are blocked.
      transports: ['websocket', 'polling'],
      tryAllTransports: true,
      timeout: CONNECT_TIMEOUT_MS,
    });
    let retry: ReturnType<typeof setTimeout> | undefined;
    // After a refusal or a disconnect by the server the library does not try again.
    const retryIfGivenUp = () => {
      if (connection.active) return;
      clearTimeout(retry);
      retry = setTimeout(() => connection.connect(), RETRY_MS);
    };

    connection.on('connect', () => setConnected(true));
    connection.on('disconnect', () => {
      setConnected(false);
      retryIfGivenUp();
    });
    connection.on('connect_error', retryIfGivenUp);
    setSocket(connection);

    return () => {
      clearTimeout(retry);
      connection.off();
      connection.disconnect();
      setSocket(null);
      setConnected(false);
    };
  }, [userId]);

  return <SocketContext.Provider value={{ socket, connected }}>{children}</SocketContext.Provider>;
};

export const useSocket = () => useContext(SocketContext);
