import { INestApplicationContext } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { IncomingMessage } from 'http';
import { ServerOptions } from 'socket.io';

/**
 * Accepts socket connections of the app only. Browsers do not apply CORS to
 * WebSockets and would send the cookie along from any website.
 */
export class SocketAdapter extends IoAdapter {
  constructor(app: INestApplicationContext, private allowedOrigin: string) {
    super(app);
  }

  createIOServer(port: number, options?: ServerOptions) {
    return super.createIOServer(port, {
      ...options,
      allowRequest: (req: IncomingMessage, decide: (err: string | null, allowed: boolean) => void) => {
        const { origin, upgrade } = req.headers;
        // Browsers leave "Origin" out of a polling request to the own address only,
        // and another website could not read the answer. WebSockets always have it.
        const ownPolling = !origin && !upgrade && req.method === 'GET';
        decide(null, origin === this.allowedOrigin || ownPolling);
      },
    });
  }
}
