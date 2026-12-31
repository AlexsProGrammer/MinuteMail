# MinuteMail client

React and Vite. Installation and local development are described in the [main README](../../README.md).

The client needs no build settings: it calls `/api` on its own address and reads the mail domain and registration setting from `/api/config`. In development Vite forwards these requests to the API ([vite.config.ts](vite.config.ts)), in production nginx does ([nginx.conf](nginx.conf)).
