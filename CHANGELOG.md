# Changelog

All notable changes to the MinuteMail monorepo will be documented in this file.

## [0.18.0] - 2026-12-31

Two-factor login.

### Added
- Two-factor login with an authenticator app (TOTP), set up in the settings with a QR code that is made in the browser, and 10 recovery codes for one use each. Each code works once.
- Logging in then takes two steps. After the password, only a preliminary session exists, which opens nothing: at most 5 attempts in 5 minutes, and at most 10 wrong codes per account and hour.
- `ADMIN_REQUIRE_2FA` closes the admin area to admins without it.
- `admin:reset-2fa <email>` for users who are locked out. A password reset does not switch two-factor login off.
- API: `POST /api/auth/login/2fa`, `POST /api/settings/2fa/setup`, `/enable` and `/disable`. `POST /api/auth/login` answers `{ "twoFactorRequired": true }` for such an account. The profile adds `twoFactorEnabled`, `twoFactorAvailable`, `twoFactorRequired` and `recoveryCodesLeft`.

### Upgrading
- Nothing changes without a new setting. To offer two-factor login, add `ENCRYPTION_KEY` (`openssl rand -hex 32`) to `.env` and keep a copy with your backups.
- A migration adds the tables. It runs on start like the others.
- If you use your own privacy page, add the new data to it (see `legal/privacy.example.md`).

## [0.17.0] - 2026-12-31

German and dark mode. **The API's error answers changed.**

### Added
- The app is available in English and German. It follows the language of the browser, and a choice in the settings is stored in the account.
- Emails from the app are written in the recipient's language. Invites use the language of the admin who sends them.
- A light and a dark colour mode, or that of the system, chosen per device in the settings. Emails stay on white.
- API: `PATCH /api/settings/preferences` with `language` (`en`, `de` or `null`). `language` is part of the profile, the session's user and the data export.
- Tests fail if a text is missing in one language or a component holds fixed text, and check contrast in both colour modes.

### Changed
- **Breaking for API users:** errors are answered with `code` (and values such as `max` or `retryAfter`) instead of `message`. Invalid input is answered with `code: "validation"` and a list `errors` of `{ field, rule }`. The answers that only held a success message are now empty objects.

### Upgrading
- A migration adds the language of an account. It runs on start like the others.
- If you use your own privacy page, add the stored language to it (see `legal/privacy.example.md`).

## [0.16.0] - 2026-12-31

Search and filters.

### Added
- The inbox is searched by sender, subject and text, and filtered by "Unread" and "With attachments".
- The dashboard searches the emails of all addresses, and filters the addresses by address or note.
- Searches are kept in the address of the page, so that "back" and a reload work.
- API: `GET /api/aliases/:id/emails` takes `q`, `unread=true` and `hasAttachments=true`, together with paging. New: `GET /api/emails/search?q=`.

## [0.15.0] - 2026-12-31

Notifications.

### Added
- The number of unread emails in the tab title, and a dot on the favicon.
- Desktop notifications for new emails while the app is in a background tab, switched on in the settings with "Notify me". They name the sender and the subject, or only "Code from …" for an email with a code. A click opens the email. With several tabs, one notifies.
- An optional sound, off by default. Both settings are kept per device.
- On iPhone and iPad, the app has to be added to the home screen; a closed or suspended app gets nothing.
- API: the live connection sends `new_email` to all tabs of the owner.

## [0.14.0] - 2026-12-31

Attachments, codes and details. **Read "Upgrading".**

### Added
- Attachments are listed, can be downloaded one by one or as a ZIP, and images can be previewed. Programs, scripts and Office files with macros ask first. There is no virus scan.
- A button "Copy 482913" for verification codes, in the list, the open email and a notification of a new one. Copying marks the email as read.
- A check of the sender with SPF, DKIM and DMARC, shown in plain words. No email is rejected because of it. `SENDER_CHECK=false` switches it off.
- A "Details" view with the headers, the path, the results of the check and the original.
- API: `GET /api/emails/:id/attachments/:attachmentId`, `/attachments.zip` and `/source`; `GET /api/emails/:id` adds `attachments`, `code` and `authResult`; list entries add `code` and `attachmentCount`.

### Fixed
- Embedded images that CSS or an encoded address refers to were not shown.

### Upgrading
Back up the database. The update adds migrations, which run when the API starts. To list the attachments of emails received earlier, run once `docker compose exec api node dist/prisma/attachments-backfill.js`. The API now asks DNS servers about each incoming email.

## [0.13.0] - 2026-12-31

Phones, keyboard and screen readers. **Read "Upgrading".**

### Added
- On phones, the inbox shows the list or the email, addresses are cards, and dialogs open from the bottom.
- Every open email has its own address (`/inbox/:aliasId/:emailId`): the back button and a reload work.
- Keyboard shortcuts in the inbox (`j`, `k`, `u`, `#`, `?`), which can be switched off; a "Skip to content" link; announcements of new emails for screen readers.
- Favicon, home screen icon and web app manifest.
- A button to show a password, and the password rule below new-password fields.

### Changed
- Dialogs are native `<dialog>` elements.
- Darker text colours, status with icon and text, touch targets of 44 px on phones.
- The footer is on the home, login and legal pages only; in the app, the legal links are in the settings.
- The ring of the timer counts from the last extension, with the time next to it. Aliases carry `lifetimeStartedAt`.

### Fixed
- After a lost connection, the page could show "Connecting…" for 20 seconds; an attempt is now given up after 8.

### Upgrading
Back up the database. The update adds a migration, which runs when the API starts.

## [0.12.0] - 2026-12-31

Addresses, dashboard and home page. **Read "Upgrading".**

### Added
- Choosing the lifetime of a new address: 10 minutes, 1 hour, 1 day or 1 week.
- A new address is copied and its inbox opens. The name is checked while it is typed.
- Notes of up to 60 characters per address, set on creation, on the dashboard or in the inbox.
- Dashboard: copy buttons, all extension options, sorting, and how many of the allowed addresses exist.
- A limit of 50 addresses per account, active and expired (`MAX_ALIASES_PER_USER`).
- `/about` for the home page, and a title per page.

### Changed
- Random addresses read like `quiet-river-fox-482139`.
- Logged-in users go from the start page to the dashboard. The home page no longer creates addresses.
- Time turns amber below 15 minutes and red below 5, and changes while the page is open.
- "MinuteMail" everywhere, also in the SMTP banner.
- API: `PATCH /api/aliases/:id/pause` takes `{ "paused": true }`; new `PATCH /api/aliases/:id` for the note; `POST /api/aliases` takes `duration` and `note` and answers 409 for a taken name and 403 at the limit; `check/:slug` answers 200 with `reason` `taken`, `used`, `reserved` or `invalid`; aliases carry `state` and `unreadCount`; `/api/config` adds `maxAliases`.

### Fixed
- Parallel requests could not be told apart: creating an address now happens in one transaction.

### Upgrading
Back up the database. The update adds a migration, which runs when the API starts. Accounts that already have more than 50 addresses keep them, but cannot create new ones until they are below the limit.

## [0.11.0] - 2026-12-31

Data lifecycle and privacy. **Read "Upgrading".**

### Added
- Export of the account, addresses and emails as a ZIP, once per hour.
- Deleting the account in the settings; admins can delete other accounts. The last admin cannot be deleted.
- Privacy and imprint pages from Markdown files in `legal/`, with templates.
- Expired addresses stay readable for 24 hours (`ALIAS_GRACE_HOURS`) with "Restore", and are listed apart on the dashboard.
- A warning with "+1 hour" shortly before an address expires.
- `cleanup:preview` and the settings `CLEANUP_ENABLED` and `LEGAL_DIR`.

### Changed
- Deleting an address removes it with its emails and originals at once. Only the address stays reserved.
- Emails live as long as their address. The limit of 7 days is gone.
- Timers count with the server's clock.
- API: aliases have no `isActive`; `DELETE /api/aliases/:id` answers `{ id }`; `/api/config` adds `serverTime`, `aliasGraceHours` and `legal`; new live event `alias_removed`.

### Fixed
- What the app calls deleted was only hidden.

### Upgrading
Back up the database. The update adds a migration, which runs when the API starts; addresses deleted before are hidden from then on and removed by the cleanup.

**Deletes data:** with `CLEANUP_ENABLED=true` the first run removes every address that expired or was deleted before, with its emails. The setting is off unless you add it. Run `docker compose exec api node dist/prisma/cleanup-preview.js` first and see "How long data is kept" in the README.

## [0.10.0] - 2026-12-31

Inbox and live updates.

### Added
- Deleting can be undone for 8 seconds. Deleted emails and their originals are removed for good after 10 minutes. From 10 emails on, deleting asks first.
- "Load more": the inbox is read in pages of 50.
- Other tabs and the dashboard follow along when emails arrive, are read, deleted or restored, and the inbox shows "Live" or "Connecting…".
- Several selected emails (at most 100) download as one ZIP file.
- The sender's name and address are shown apart, with a warning if the name contains another address.

### Changed
- One live connection for the whole app. The app asks the server itself only while that is down, and when a tab becomes visible again.
- Downloaded files are named after date and subject.
- API: the list of emails is `{ items, nextCursor, unreadCount }`; `GET /api/emails/:id` answers with the state after reading and without the alias; deleting answers `{ deletedIds }` and skips IDs that are not yours or gone; `join_alias` and `leave_alias` are acknowledged with `{ ok }`.

### Fixed
- New emails appear at once instead of after a reload or up to 30 seconds.
- An opened email counts as read straight away, so it can be marked as unread.
- A slow answer no longer replaces the email opened after it.
- Deleting no longer marks emails as read, and deleting an already deleted one is no error.
- No stray "0" for empty emails, and no "no content" while an email still loads.
- An unknown address says so instead of opening the dashboard.

### Upgrading
Back up the database. The update adds a migration, which runs when the API starts.

## [0.9.0] - 2026-12-31

Safe email viewer.

### Security
- Emails are shown in a sandboxed frame of their own. Their code cannot run, and they cannot cover or change the app.
- Opening an email contacts nobody: images, styles and fonts from other servers are blocked.
- Links are disabled until confirmed or enabled, and only web and mail addresses are accepted. Permissions for images and links hold for one email only.

### Added
- "Load images" for one email, with a note about what the sender learns.
- A choice between "Formatted" and "Plain text", with clickable addresses in plain text.
- The link dialog shows the real domain, warns about a different address in the link text and about international characters, and has "Copy link".

### Changed
- Emails keep their own formatting, such as styles, widths and background colors.
- Images over unencrypted `http:` are never loaded.
- The browser tests of the viewer run in Chromium, Firefox and WebKit: `pnpm exec playwright install --with-deps chromium firefox webkit`.

### Fixed
- Clicks on formatted text or images inside a disabled link did nothing.

## [0.8.0] - 2026-12-31

Mail receiving. **Read "Upgrading".**

### Security
- Emails above the size limit are no longer read into memory, and a sender that goes on to twice the limit is cut off.
- The mail server limits connections (in total and per address), recipients, and the storage of an address.
- The log holds no complete email addresses; `LOG_LEVEL=debug` adds them.
- Downloads of older emails can no longer contain headers chosen by the sender.

### Added
- The original of every email is kept, and the download is that original.
- A "Mailbox full" note in the inbox.
- `MAIL_TLS_CERT` and `MAIL_TLS_KEY` for a certificate of your own; renewed files are loaded without a restart.
- Settings for all limits, and `LOG_LEVEL`. See `.env.example`.

### Changed
- Addresses are the same in upper and lower case. Chosen names need at least 3 characters and cannot start or end with a dot or contain two in a row.
- Paused addresses accept emails and discard them.
- Refused emails get matching SMTP codes (451, 452, 421, 550, 552, 554).
- Downloading an email no longer marks it as read.
- Outgoing mail on port 465 uses TLS from the start.
- The memory limit of the API container is 1 GB.

### Fixed
- Emails with NUL characters are stored instead of being retried by the sender for days.
- The size of an email is its real size.

### Upgrading
1. Back up the database. It grows faster from now on, because originals are kept.
2. The update converts addresses to lower case. If two differ only in case, the API does not start and its log names them with their IDs, the oldest first. It keeps the address. Rename each of the others (this keeps their emails), clear the failed migration and start again:
   ```bash
   docker compose stop api
   docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<'SQL'
   UPDATE "Alias" SET "address" = "id" || '@invalid', "isActive" = false WHERE "id" = '<id>';
   SQL
   docker compose run --rm --entrypoint node_modules/.bin/prisma api migrate resolve --rolled-back 5_lowercase_addresses
   docker compose up -d
   ```

## [0.7.0] - 2026-12-31

Accounts, invites and admin. **Read "Upgrading".**

### Security
- Changing the email address needs the password, and takes effect only once the new address is confirmed. The old one is told.
- Links sent by email are stored as hashes, work exactly once, belong to one address, and are limited to 1 per minute, 5 per hour and account, and 5 per day and address.
- Invites work exactly once, also with simultaneous registrations.
- New passwords need at least 10 characters. Shorter existing ones keep working.
- With open registration, registering a taken address answers like a free one; its owner gets a notice.
- An address of the mail domain itself cannot be used for an account.
- Locked accounts no longer receive emails.

### Added
- Password reset: "Forgot your password?" on the login page, or `admin:reset-link` without outgoing mail.
- Admin area with users (lock, admin role, end sessions, send a reset link), invites and an overview.
- The app says when an invite email could not be sent. Accounts created with an emailed invite are verified.
- `mailEnabled` in `GET /api/config`.

### Changed
- With outgoing mail, unverified users can extend an address to 24 hours at most.
- Email addresses of accounts are stored in lower case.
- `POST /api/auth/register` answers with a message instead of the new user.
- `PATCH /api/settings/email` is now `POST` and needs `password`. `GET /api/auth/verify-email` is now `POST` with `token` in the body.
- Invites moved from the settings to the admin area.

### Removed
- `POST /api/auth/resend-verification`, which sent nothing.

### Upgrading
1. Back up the database.
2. Links for verifying an address that were sent before the update no longer work. Users can ask for new ones.
3. The update converts account addresses to lower case. If two accounts differ only in case, the API does not start and its log names the address. To see all of them:
   ```bash
   docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT lower(email), count(*) FROM \"User\" GROUP BY 1 HAVING count(*) > 1;"'
   ```
   Delete or rename all but one account of each (**deletes data** if you delete), then clear the failed migration and start again:
   ```bash
   docker compose stop api
   docker compose run --rm --entrypoint node_modules/.bin/prisma api migrate resolve --rolled-back 2_lowercase_emails
   docker compose up -d
   ```

## [0.6.0] - 2026-12-31

Login and access control. **Deletes data and logs everyone out, read "Upgrading".**

### Security
- Every route needs a login, except for logging in, registering, verifying an address, checking an invite, `/api/config` and `/api/status`. Guest addresses are gone.
- Other users' aliases and emails answer "not found".
- Logins are server-side sessions in an HttpOnly cookie instead of a token in the browser's storage. They end after 14 days, or 3 days without use.
- Logout, a password change and locking an account take effect at once, including open live connections.
- Requests that change something, and live connections, are accepted only from `CLIENT_URL`.
- Live connections need a login and can follow only the user's own aliases. The announcement of a new email no longer contains its content.
- Rate limits are counted in Redis: 120 requests per minute and route, and stricter ones for logging in, registering and creating aliases.
- All failed logins give the same answer in the same time.
- Input is checked more strictly, unknown fields are refused, and errors reveal no internal details.
- Security headers for the API, and a Content-Security-Policy for the client.

### Added
- "Log out on all devices" in the settings.
- After logging in, the app returns to the page that was asked for.
- API tests that check every registered route for access without a login and by another user.

### Changed
- "Create Temporary Email" on the home page asks for a login first.
- `POST /api/auth/login` answers 200 with `{ user }` and a cookie. New: `logout`, `logout-all` and `me` under `/api/auth`.
- Passwords are limited to 72 bytes, because the rest was ignored.

### Removed
- `JWT_SECRET`, Passport and JSON Web Tokens.
- `GET /api/settings/verify/:token`, a second copy of `/api/auth/verify-email`.

### Fixed
- Downloading an email did not work for logged-in users.

### Upgrading
1. Back up the database. The update **deletes all aliases without an owner** (guest addresses) and their emails. To see how many there are:
   ```bash
   docker compose exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT count(*) FROM \"Alias\" WHERE \"userId\" IS NULL;"'
   ```
2. Check that `CLIENT_URL` in `.env` is exactly the address shown in the browser, including `https` and without `www.` if you do not use it. Otherwise nobody can log in.
3. `git pull` and `docker compose up -d --build`.
4. Remove `JWT_SECRET` from `.env`. If `ADMIN_PASSWORD` is longer than 72 bytes, shorten or remove it.

Everyone has to log in again. Accounts with a password longer than 72 bytes can no longer log in.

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
