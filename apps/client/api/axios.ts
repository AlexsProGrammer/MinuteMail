import axios from 'axios';

const api = axios.create({
  // Same address as the client: nginx (or Vite in development) forwards /api.
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      // We don't force redirect here to avoid loops, UI should react to auth state
    }
    return Promise.reject(error);
  }
);

export default api;
