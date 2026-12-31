import axios from 'axios';

const api = axios.create({
  // Same address as the client: nginx (or Vite in development) forwards /api.
  // The session cookie is HttpOnly and sent by the browser itself.
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

let unauthorizedHandler: (() => void) | null = null;

/** Called when a request is answered with 401, because the session has ended. */
export function onUnauthorized(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // A failed login is not an ended session.
    if (error.response?.status === 401 && !error.config?.url?.startsWith('/auth/login')) {
      unauthorizedHandler?.();
    }
    return Promise.reject(error);
  }
);

export default api;
