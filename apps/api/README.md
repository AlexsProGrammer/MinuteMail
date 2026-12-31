# MinuteMail API

NestJS API, SMTP receiver and WebSocket gateway. Installation and local development are described in the [main README](../../README.md). The settings are listed in [.env.example](../../.env.example).

All HTTP routes start with `/api`. `GET /api/config` returns the public settings for the client, and `GET /api/status` answers 503 while Postgres or Redis is unavailable.

The database schema is in `prisma/schema.prisma`, changes to it in `prisma/migrations`.

| Module | Purpose |
| --- | --- |
| `auth`, `users`, `invites` | Accounts, login and invite links |
| `aliases`, `emails` | Addresses and received emails |
| `smtp` | Receives incoming mail |
| `gateway` | Live updates |
| `cleanup` | Removes expired data |
| `settings`, `email-sender` | Account settings and outgoing mail |
| `status`, `app-config` | Health and public settings |
