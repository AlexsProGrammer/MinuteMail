# MinuteMail

A self-hosted service for temporary email addresses. It receives mail itself, shows it in the browser and deletes addresses after they expire.

- Built-in SMTP server for incoming mail, no third-party mail provider needed
- Random or custom addresses, with a note, that are copied on creation and can be paused, extended and deleted
- Deleted means deleted: expired addresses and their emails are removed, accounts can be exported and deleted
- Accounts with password reset, single-use invite links and an admin area. Nothing works without a login
- Logins in an HttpOnly cookie that can be ended at once, and rate limits against guessing passwords
- NestJS, React, PostgreSQL and Redis, run with Docker Compose

```
Internet ── 443 ─→ nginx on the server (TLS) ─→ web container ─┬→ static client
                                                               └→ /api, /socket.io → api container ─→ postgres, redis
Internet ── 25 ──────────────────────────────────────────────────→ api container
```

Only the web container (on `127.0.0.1`) and port 25 are published.

> **Invited users only.** Do not open registration to strangers yet. Add your [legal pages](legal/README.md) before you invite anyone.

## Requirements

- A Linux server with Docker and the Compose plugin
- Port 25 reachable from the internet. Many providers block it (Hetzner may need a support request). Nothing else on the server, such as Postfix, may use it
- A domain, and nginx with a TLS certificate on the server

## DNS

The web address of the app (`CLIENT_URL`) and the mail domain (`DOMAIN`, the part after the `@`) are separate settings. For the app at `mail-app.example.com` and addresses `@example.com`:

| Type | Name | Value | Purpose |
| --- | --- | --- | --- |
| A | `mail-app.example.com` | server IP | Web app |
| A | `mail.example.com` | server IP | Mail server |
| MX | `example.com` | `10 mail.example.com` | Sends mail for the domain to the server |
| TXT | `example.com` | `v=spf1 -all` | States that the domain sends no mail. If you send invites from this domain, use your mail provider's record instead |
| CAA | `example.com` | `0 issue "letsencrypt.org"` | Recommended: only this authority may issue certificates |

MinuteMail reserves names such as `admin@` and `postmaster@`, so users cannot claim the addresses that certificate authorities use to verify domain ownership.

## Installation

1. Get the code and create the settings file:

   ```bash
   git clone <repository-url> minutemail
   cd minutemail
   cp .env.example .env
   ```

2. Edit `.env` and change every value marked `CHANGE`. The file explains each setting.

3. Start it:

   ```bash
   docker compose up -d --build
   docker compose ps          # all four services become "healthy"
   ```

4. Set up nginx on the server: copy [deploy/nginx/minutemail.config](deploy/nginx/minutemail.config) to `/etc/nginx/conf.d/minutemail.conf`, replace `your-domain` and the certificate paths, then run `sudo nginx -t && sudo systemctl reload nginx`.

5. Open `CLIENT_URL` and log in. The address in the browser must be exactly `CLIENT_URL`; from any other one, logging in is refused.

6. Test incoming mail from **another** network: create an address in the app, then run

   ```bash
   swaks --to <address> --server mail.example.com
   ```

### First admin

`ADMIN_EMAIL` and `ADMIN_PASSWORD` (at least 10 characters) create the first admin at startup while no admin exists. Changing the password there later has no effect, so remove it after the first login.

For an installation that has users but no admin:

```bash
docker compose exec api node dist/prisma/admin-promote.js you@example.com
```

### Accounts

Admins manage accounts and invites under "Admin" in the app. They see how many emails and how much storage an account has, but no content.

Outgoing mail (`SMTP_HOST` and the related settings) is optional. With it, users can verify and change their address and reset a forgotten password; until they are verified, their addresses last 24 hours at most. Without it, none of this is offered, and a forgotten password is reset with a link that you hand to the user. It works once, within an hour:

```bash
docker compose exec api node dist/prisma/admin-reset-link.js user@example.com
```

In local development: `pnpm --filter api admin:reset-link user@example.com`.

### Two-factor login

Users can require a code from an authenticator app (TOTP) after the password. It needs `ENCRYPTION_KEY` in `.env` (`openssl rand -hex 32`), which encrypts the secrets in the database. Without the key, the feature is not offered. Keep the key with your backups: if it is lost or changed, the codes of the apps stop working, while recovery codes and `admin:reset-2fa` still do.

Setting it up shows 10 recovery codes, each valid once. Resetting a password does not switch two-factor login off. `ADMIN_REQUIRE_2FA=true` closes the admin area to admins until they have set it up.

For a user who lost both the app and the recovery codes (make sure it is really them):

```bash
docker compose exec api node dist/prisma/admin-reset-2fa.js user@example.com
```

In local development: `pnpm --filter api admin:reset-2fa user@example.com`. This also logs the account out everywhere.

### Addresses

One account has at most 50 addresses at once, active and expired together (`MAX_ALIASES_PER_USER`). New ones last 10 minutes, 1 hour, 1 day or 1 week.

### Incoming mail

The mail server refuses emails above `MAIL_MAX_BYTES` (10 MB), full mailboxes (500 emails or 50 MB per address), more than 20 recipients, and more than 50 connections, 10 of them from one address. `.env.example` names the settings. The limit per sender address works only if Docker passes on the real address.

Each open connection may hold one email in memory. If you raise `MAIL_MAX_CLIENTS` or `MAIL_MAX_BYTES`, raise the `mem_limit` of the API in `docker-compose.yml` as well.

Paused addresses accept emails and discard them; the sender is not told.

Senders can encrypt with STARTTLS. Without configuration the certificate is self-signed, which most accept. To use a real one, mount it into the API container, for example in a `docker-compose.override.yml`:

```yaml
services:
  api:
    volumes:
      - /etc/minutemail/tls:/certs:ro
```

and set `MAIL_TLS_CERT=/certs/fullchain.pem` and `MAIL_TLS_KEY=/certs/privkey.pem`. The files must be readable by the user `node` (UID 1000). Copy them there after each renewal; the API reloads them within a minute.

Each email is checked with SPF, DKIM and DMARC, and the result is shown with it. Nothing is rejected because of it. The check needs DNS and the real address of the sending server; it is given up after 5 seconds. `SENDER_CHECK=false` switches it off.

The log holds no complete email addresses. `LOG_LEVEL=debug` adds them.

### Notifications

The title and icon of the tab show unread emails. Under "Settings", each device can switch on desktop notifications for emails that arrive while the app is in the background, and a sound. They need HTTPS (or `localhost`). A notification never shows a verification code. The app has no push service: a closed tab or a suspended app gets nothing. On iPhone and iPad, the app also has to be added to the home screen.

## How long data is kept

| What | Kept |
| --- | --- |
| Address | 10 minutes to 1 week, as chosen; extendable up to 90 days ahead |
| Expired address and its emails | readable and restorable for 24 hours (`ALIAS_GRACE_HOURS`), then removed |
| Emails | as long as their address |
| Deleted address or account | removed at once |
| Deleted single email | removed after 10 minutes |
| Used or expired account links / invites | 7 / 30 days |
| Backups | as long as you keep them |

Deleted addresses stay reserved, so nobody else can take them over. Backups still contain deleted data: decide how long you keep them, delete older ones, and name the period on your privacy page. Postgres frees the space of deleted rows after `VACUUM` (it runs by itself), and its files do not shrink at once.

Expired addresses and old invites are removed only with `CLEANUP_ENABLED=true`, which `.env.example` sets. Until then the API logs a daily reminder. On a server that already holds data:

```bash
# 1. Back up (see below).
# 2. Update. Without the setting nothing expired is removed.
# 3. See how much would go. Only numbers, nothing is changed.
docker compose exec api node dist/prisma/cleanup-preview.js
# 4. If that is right, set CLEANUP_ENABLED=true in .env, then:
docker compose up -d
```

In local development: `pnpm --filter api cleanup:preview`.

## Attachments

Files are not stored twice: they are read from the original email. There is **no virus scan**. Consider one (for example ClamAV) before opening the service to strangers.

Emails that arrived before version 0.14.0 need one run to list their files:

```bash
docker compose exec api node dist/prisma/attachments-backfill.js
```

In local development: `pnpm --filter api attachments:backfill`.

Users export their data (once per hour) and delete their account in the settings. Admins can delete accounts under "Admin".

## Update

Back up first, then:

```bash
git pull
docker compose up -d --build
```

Database changes are applied automatically when the API starts. Read the "Upgrading" section of the [changelog](CHANGELOG.md) before each update.

## Backup and restore

The data is in Postgres. Keep a copy of `.env` as well.

```bash
# Backup
docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' > backup.sql

# Restore: replaces the current data
docker compose stop api
docker compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < backup.sql
docker compose start api
```

`docker compose down` keeps the data. `docker compose down -v` **deletes it**.

## Local development

Needs Node.js 24 and pnpm 12.

```bash
pnpm install
cp .env.example .env
```

In `.env`, set `CLIENT_URL=http://localhost:3000` (and open exactly that, not `127.0.0.1`), fill in the other values marked `CHANGE`, and keep the password in `DATABASE_URL` equal to `POSTGRES_PASSWORD`. Then:

```bash
# Postgres and Redis, published on 127.0.0.1 only
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --wait postgres redis

# Database schema (Prisma does not read the .env in the repository root by itself)
set -a; . ./.env; set +a
pnpm --filter api exec prisma generate
pnpm --filter api exec prisma migrate deploy

# Client on http://localhost:3000, API on port 3010
pnpm dev
```

Vite forwards `/api` and `/socket.io` to the API, the same way nginx does in production. Incoming mail arrives on port 2525.

### Tests

| Command | Runs |
| --- | --- |
| `pnpm check` | Type check, lint and unit tests for both apps |
| `pnpm test:api` | API tests against a real test database |
| `pnpm test:browser` | Playwright against the built app |

The last two need their own Postgres and Redis, and the browser tests need their browsers once (the email viewer is also checked in Firefox and WebKit):

```bash
docker compose -f docker-compose.test.yml up -d --wait
pnpm exec playwright install --with-deps chromium firefox webkit
```

The tests **empty** the database they use. They refuse any database whose name does not end in `_test`. Ports 2626, 3300 and 3310 must be free.

### Good to know

- After changing `schema.prisma`, create a migration with `pnpm --filter api exec prisma migrate dev`. Never use `prisma db push` on a server.
- `pnpm --filter api dev:seed` creates `test@example.com` with a known password. It refuses to run in production.
- `./kill.sh` frees the development ports.

If port 5432 or 6379 is already in use, set `POSTGRES_PORT` or `REDIS_PORT` in `.env` and use the same port in `DATABASE_URL`.

## Hosting in Germany

A public service needs a legal notice (Impressum, § 5 DDG) and a privacy policy that explains how emails are processed and when they are deleted. See [legal/README.md](legal/README.md) for templates. They are not legal advice.

## License

[GNU General Public License v3.0](LICENSE)
