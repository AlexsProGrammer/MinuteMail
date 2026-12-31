# Changelog

All notable changes to the MinuteMail monorepo will be documented in this file.

## [0.5.0] - 2026-12-31

Tests and client cleanup. No new settings and no database changes.

### Added
- `pnpm check`, `pnpm test:api` and `pnpm test:browser`, with a test database in `docker-compose.test.yml`.
- A browser test of the main path, ESLint for both apps, a GitHub Actions workflow and Dependabot.
- A "Page not found" page, and a "Reload" page instead of a blank one after a display error.
- Lists show loading, error with "Try again", and empty as separate states.

### Changed
- Tailwind CSS 4 is part of the build. The browser no longer loads anything from other servers.
- Messages appear as notifications in the app instead of browser dialogs.
- NestJS 11 with Express 5, Nodemailer 11, and current versions of the other packages.
- The unused second copy of the client in `apps/client/src` was removed.

### Fixed
- `pnpm dev` showed a blank page, because the API proxy also caught the client's own `api/` folder.
- Copy buttons report success only if copying worked, also without HTTPS.
- A failed availability check no longer shows "Alias available".

### Upgrading
Back up, then `git pull` and `docker compose up -d --build`. Nothing else is needed.

## [0.4.0] - 2026-12-31

Installation and deployment release. **Existing installations need manual steps, read "Upgrading".**

### Added
- One `docker-compose.yml` in the repository root that runs the client (`web`), API, Postgres and Redis, with health checks, log rotation and memory limits.
- Images for the API and the client. The API image contains production dependencies only and runs as `node`.
- Database migrations with a baseline (`0_init`), applied at startup.
- `GET /api/config`, so one build of the client works for every installation.
- One `.env.example` in the repository root.
- Tests for the environment settings.

### Changed
- Client and API share one web address: all routes start with `/api`, and CORS was removed.
- Incoming mail is published on port 25 (`SMTP_PUBLIC_PORT`) instead of 578.
- The API listens on port 3010 by default, and Node.js 24 is required.
- `GET /api/status` answers 503 while Postgres or Redis is unavailable.
- Rate limits use the visitor's address behind the reverse proxy.
- The nginx example moved to `deploy/nginx`, forwards WebSocket connections and sets HSTS.
- `kill.sh` asks before it stops a process.
- The license is stated as GPLv3 everywhere, matching `LICENSE`. New documentation.

### Fixed
- Installation with a current pnpm works, and the production image contains `nodemailer` and `prisma`.
- Containers shut down cleanly.

### Upgrading
1. Back up the database **before** you pull, and stop the old containers: `cd apps/api && docker compose down`. Do **not** add `-v`, which deletes the data. If you already pulled, run `docker rm -f minutemail-api minutemail-postgres minutemail-redis` instead.
2. `git pull`, then move your settings to the repository root: `mv -n apps/api/.env .env`.
3. In `.env`: remove `SMTP_INCOMING_PORT` (the API does not start with it), `CORS_ORIGINS` and `PORT`. Set `CLIENT_URL` to the one address of the app and `DOMAIN` to the mail domain.
4. Check `docker volume ls`. The data is expected in `api_postgres_data` and `api_redis_data`. If your volumes have other names, set `POSTGRES_VOLUME` and `REDIS_VOLUME` in `.env`, or you start with an empty database.
5. Mark the existing database as up to date (once), then start:
   ```bash
   docker compose build
   docker compose up -d --wait postgres redis
   docker compose run --rm --entrypoint node_modules/.bin/prisma api migrate resolve --applied 0_init
   docker compose up -d --wait
   ```
   Without the third command the API stops with `P3005`.
6. Point the server's nginx to the web container (`127.0.0.1:8080`) using `deploy/nginx/minutemail.config`, and serve the client from the same address. Remove a separately hosted client and its old DNS record.
7. Incoming mail now uses port 25. Remove any port forwarding from 25 to 578, and check that no other mail server uses port 25.

## [0.3.0] - 2026-12-31

Security release. **Read "Upgrading" before you deploy it.**

### Security
- Incoming emails could reach recipients of an earlier message sent over the same SMTP connection. Each email now goes only to its own recipients.
- The production startup no longer creates `test@example.com` with a known password, and the seed script refuses to run in production.
- Administrative names such as `admin@`, `postmaster@` and `hostmaster@` can no longer be claimed as aliases.
- Postgres and Redis are no longer published by Docker Compose, Redis requires a password, and the API listens on `127.0.0.1` only.
- The first registered user no longer becomes admin automatically.

### Added
- `ADMIN_EMAIL` and `ADMIN_PASSWORD` create the first admin at startup.
- `admin:promote <email>` script for existing installations.
- `docker-compose.dev.yml` publishes the databases on `127.0.0.1` for local development.
- "Copied" feedback for invite links.
- Tests for email delivery, reserved names and the admin bootstrap.

### Fixed
- Reloading the page no longer logs you out. If the server cannot be reached, a "Try again" screen is shown.
- Invite links now point to the app, and invites restricted to an email address can be used.
- The Docker image builds again (pnpm pinned to version 10).

### Upgrading
1. Add `REDIS_PASSWORD` to `.env` (`openssl rand -hex 32`). Docker Compose does not start without it.
2. If no account is an admin, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (at least 10 characters), or run `docker compose exec api npx tsx prisma/admin-promote.ts <email>`.
3. The reverse proxy must run on the same machine as the API.
4. An existing `test@example.com` account is **not** removed automatically. Delete its aliases first, then the account.
5. Existing aliases with reserved names are not removed. Check who owns them.

## [0.2.4] - 2026-02-05

### Added
- **Settings Page**: New account management page with profile display, password change, and email change functionality
- **Master Admin System**: First registered user automatically becomes master admin with special privileges
- **Invite System**: Master admin can create time-limited invite links to allow registration even when disabled
  - Invite links can be restricted to specific email addresses
  - Invites can be revoked and tracked (used/expired status)
- **Email Sender Service**: Nodemailer-based email service for sending verification and invite emails (SMTP config required)
- Settings link added to navigation header for logged-in users

### Changed
- Registration page now supports invite token query parameter (`?invite=TOKEN`)
- Auth response now includes `isMasterAdmin` flag for frontend access control
- User model extended with `isMasterAdmin` and `emailVerified` fields

### Database
- Added `isMasterAdmin` (Boolean) field to User model - first user defaults to true
- Added `emailVerified` (Boolean) field to User model
- Added `InviteToken` model for invite link management

### Environment Variables (New)
- `SMTP_HOST` - SMTP server hostname
- `SMTP_MAIL_PORT` - SMTP server port
- `SMTP_USER` - SMTP username
- `SMTP_PASS` - SMTP password
- `SMTP_FROM` - Default from email address

## [0.2.3] - 2026-02-05

### Added
- **Inbox Toolbar**: Full-featured toolbar with delete, download, copy, refresh, and time extension options (+10min, +1hour, +1day, +1week, +1month)
- **Circular Progress Timer**: Visual timer with progress ring showing remaining time in days/weeks format
- **Email Management**: Mark emails as read/unread, download as .eml, bulk delete, secure HTML viewing
- **Secure Email Viewing**: DOMPurify sanitized HTML with disabled links by default and link activation controls with warning modal
- **Custom Alias Naming**: Create aliases with custom names, real-time availability check including historical usage
- **Alias Pause/Resume**: Temporarily pause alias to drop incoming emails
- **Unread Badge**: Dashboard shows unread email count per alias with visual badge
- **Extended Time Display**: Timer now shows days/weeks for longer durations

### Changed
- Completely redesigned Inbox UI with modern toolbar, email list with selection, and secure email viewer
- Dashboard alias list with enhanced controls (pause/resume, unread badges, reload button)
- Timer component supports extended format display with days/weeks

### Database
- Added `isPaused` field to Alias model
- Added `isRead` field to Email model
- Added `UsedAddress` table for custom name history tracking

## [0.2.2] - 2026-02-05

### Fixed

- **Auth Response Format**: Backend now returns `accessToken` (camelCase) and `user` object to match frontend expectations.
- **WebSocket Event Name**: Frontend now emits correct `join_alias` event (was `join_room`).
- **Missing Entity Field**: Added `createdAt` field to Alias entity for proper Dashboard sorting.

### Changed

- Updated bcrypt to bcryptjs for better cross-platform compatibility.

### Infrastructure

- Added root-level CHANGELOG.md for monorepo versioning.

## Earlier client changelog

The client kept its own version numbers before the monorepo.

### Client [0.0.7] - 2024-05-22
#### Security & Robustness
- **Strict HTML Sanitization**: `EmailViewer` now uses an allow-list approach for DOMPurify to prevent XSS and layout breakage.
- **Auth Resilience**: Implemented global 401 error handling via event dispatching to ensure immediate logout upon token expiry.

#### Added
- **Email Actions**: Added "Download" (as .html) and "Delete" buttons to the Email Viewer.
- **Custom Aliases**: Users can now specify a custom prefix when creating an alias in the Dashboard.
- **Tests**: Updated tests for EmailViewer to cover new actions.

### Client [0.0.6] - 2024-05-22
#### Added
- **Notifications**: Integrated `react-hot-toast` for application-wide alerts (New Email, Copy Success, Errors).
- **CopyButton**: Reusable component with "Copied!" feedback state.
- **Mobile UX**: 
  - Inbox now acts as a native mobile app with split-view navigation (List ↔ Detail).
  - Added "Back" navigation for mobile email viewing.
- **Dependency**: Added `react-hot-toast` to import map.

### Client [0.0.5] - 2024-05-22
#### Added
- **User Dashboard**: Full CRUD management for persistent aliases.
- **Alias Management**: Create, Delete, and Extend duration (1 hour) for aliases.
- **Modal Component**: Reusable UI component for dialogs.
- **Dashboard UI**: List view with status indicators and quick actions.
- **Tests**: Integration tests for Dashboard API interactions.

### Client [0.0.4] - 2024-05-22
#### Added
- **Real-Time WebSockets**: Implemented `useSocket` hook for live email delivery updates.
- **Inbox Functionality**: Complete split-view inbox with email list and detail viewer.
- **Secure Email Rendering**: Added `EmailViewer` component using `DOMPurify` to sanitize HTML content.
- **Dependencies**: Added `socket.io-client`, `dompurify`, and `dayjs`.
- **Tests**: Unit tests for socket connection logic and HTML sanitization.

### Client [0.0.3] - 2024-05-22
#### Added
- **Guest Alias Generation**: Home page now supports one-click temporary email creation via API.
- **Timer Component**: Visual countdown for email expiration.
- **Inbox Updates**: Display alias address and remaining time in the Inbox header.
- **Utils**: Time formatting helper functions.
- **Tests**: Unit tests for Timer component and Home page logic.

### Client [0.0.2] - 2024-05-22
#### Added
- **Authentication Layer**: Implemented JWT-based auth with Axios interceptors.
- **Auth Context**: Global state management for user sessions (`login`, `register`, `logout`).
- **Protected Routes**: Login/Register pages now functional.
- **Layout Updates**: Navigation adapts to login state.
- **Tests**: Added unit tests for AuthContext and API logic.

### Client [0.0.1] - 2024-05-22
#### Added
- Initial project setup with React + TypeScript + Vite structure.
- Configuration for Tailwind CSS (via CDN).
- Base UI components: Button, Input, Card.
- Layout and Routing setup.
- Core types definition.
- Documentation files (Knowledge Base, Plans).
