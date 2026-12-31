# MinuteMail audit

Date: 2026-12-31 · Commit: `cda22d4` · Scope: `apps/api`, `apps/client`, deployment files, docs

## Summary

The structure is sound: clear NestJS modules, ownership checks on every alias and email route, hashed passwords, and sanitized email HTML. It is **not ready for a public deployment**. The most urgent problems are:

1. Emails can be delivered to the wrong person's inbox (C1).
2. Every Docker start creates a login with a publicly known password (C2).
3. Anyone can claim `admin@` or `postmaster@` on your domain without an account (C3).
4. Reloading the page logs the user out (C4).
5. A fresh install does not start, and with the default settings nobody can register (C6, C7, C8).

| Category | Findings |
| --- | --- |
| 1. Issues | 8 critical, 17 high, 23 medium |
| 2. Features | 10 missing, 9 to improve |
| 3. UI/UX | 7 high, 11 medium, 7 low |

### How this was checked

All source files were read. The API was then run in a separate copy with its own Postgres and Redis, and the built client was operated in Chrome at desktop and phone size.

- **Tested**: the behaviour was reproduced.
- **From code**: concluded from reading the code or configuration, not reproduced.

Not covered: load testing, delivery from real mail providers, browsers other than Chrome, and your live server.

### Severity

- **Critical**: exposes data or accounts to outsiders, or breaks a core function for everyone.
- **High**: serious security or privacy weakness, or a visible feature that does not work.
- **Medium**: wrong behaviour in some situations, or a weakness that needs other conditions.

---

# 1. Issues

## Critical

### C1. Emails can land in another user's inbox
**Where:** [smtp.service.ts:52-67](apps/api/src/modules/smtp/smtp.service.ts#L52-L67) · **Tested**

Accepted recipients are stored in `session.acceptedAliases`. That list is never cleared, and one SMTP connection can carry several emails. Each later email is also delivered to all recipients of the earlier ones.

In the test, one email went to Alice and a second to Bob over the same connection. Alice received both. Mail servers commonly reuse connections, so this can happen without an attacker.

**Fix:** Do not keep recipients on the session. In `onData`, read `session.envelope.rcptTo`, which the library resets for each message, remove duplicates, and look the aliases up again. Add a test that sends two emails over one connection.

### C2. Every Docker start creates an account with a known password
**Where:** [entrypoint.sh:12-14](apps/api/entrypoint.sh#L12-L14), [seed.ts:9-22](apps/api/prisma/seed.ts#L9-L22) · **Tested**

The container always runs the seed script, which creates `test@example.com` with password `password123`. Login works even with `REGISTER=false`. If you delete or rename the account, the next start creates it again. The script also prints the password hash to the logs.

**Fix:** Remove the seed step from `entrypoint.sh` and refuse to seed when `NODE_ENV=production`. Delete this account on any running server now.

### C3. Anyone can claim `admin@`, `postmaster@` and similar addresses
**Where:** [create-alias.dto.ts](apps/api/src/modules/aliases/dto/create-alias.dto.ts), [aliases.controller.ts:13-18](apps/api/src/modules/aliases/aliases.controller.ts#L13-L18) · **Tested**

`POST /aliases` with `{"slug":"admin"}` succeeded without a login. Some certificate authorities and services accept email to `admin@`, `administrator@`, `webmaster@`, `hostmaster@` or `postmaster@` as proof of domain ownership. An outsider could use that to obtain a certificate for your domain.

**Fix:** Block a list of reserved names, ignoring upper and lower case. Include the five above plus `abuse`, `security`, `root`, `noreply`, `support` and `mailer-daemon`. Require login (see H1). A CAA DNS record limits the damage further.

### C4. Reloading the page logs the user out
**Where:** [AuthContext.tsx:20-44](apps/client/context/AuthContext.tsx#L20-L44) · **Tested**

On load the client calls `GET /auth/profile`. The API has no such route, only `/settings/profile`, so it answers 404. The client treats that as an invalid session and deletes the token. Any reload, bookmark or new tab ends at the login page. `refreshUser()` fails for the same reason.

**Fix:** Call `/settings/profile`, and delete the token only on a 401, not on network errors or a 404.

### C5. Postgres and Redis are published to the network
**Where:** [docker-compose.yml:35-45](apps/api/docker-compose.yml#L35-L45) · **From code**

Both services publish their ports on all interfaces, and Redis has no password. Docker's published ports usually bypass `ufw` rules. On a VPS without an external firewall, Redis is open to the internet and Postgres is protected only by its password.

**Fix:** Remove both `ports` entries, because the API reaches them over the internal Docker network. If you need local access, use `127.0.0.1:5432:5432`. Set a Redis password.

### C6. With the default setting, no admin can ever be created
**Where:** [auth.controller.ts:26-48](apps/api/src/modules/auth/auth.controller.ts#L26-L48), [users.service.ts:16-20](apps/api/src/modules/users/users.service.ts#L16-L20) · **Tested**

`REGISTER` defaults to `false`, registration then needs an invite, and only an admin can create invites. An empty system answers every registration with 403. If you open registration instead, the first stranger to register becomes master admin.

**Fix:** Create the first admin from environment variables such as `ADMIN_EMAIL` and `ADMIN_PASSWORD`, or with a command-line script. Stop granting admin to the first person who registers.

### C7. Invites do not work from the UI
**Where:** [Settings.tsx:160-173](apps/client/pages/Settings.tsx#L160-L173), [Register.tsx:54-63](apps/client/pages/Register.tsx#L54-L63) · **Tested**

There are two separate bugs:

- **Copied links open the home page.** They use `/register?invite=…`, but the app uses hash routing and needs `/#/register?invite=…`. They also use `VITE_DOMAIN`, which is the mail domain and not necessarily the web address.
- **Invites restricted to an email always fail.** The email field is `disabled`, and browsers leave disabled fields out of form data. Submitting shows "Please fill in all fields". Emailed invites are always restricted, so they always fail.

**Fix:** Build the link from `window.location.origin` plus `/#/register`, or let the API return it. Use `readOnly` instead of `disabled`.

### C8. A fresh installation does not start
**Tested**, three independent causes:

| Cause | Where | Fix |
| --- | --- | --- |
| The Docker build fails at `pnpm install`. pnpm is not pinned, and the current version rejects the blocked build scripts. There is also no lockfile in the build, so dependency versions differ each time. | [Dockerfile:10-16](apps/api/Dockerfile#L10-L16) | Pin pnpm with `packageManager`, build from the repo root with the lockfile, and approve the required build scripts |
| `.env.example` lacks the required `POSTGRES_HOST`, `POSTGRES_USER`, `POSTGRES_PASSWORD` and `POSTGRES_DB`, and its `CLIENT_URL` is not a valid URL | [.env.example](apps/api/.env.example), [env.schema.ts](apps/api/src/config/env.schema.ts) | Complete the example, or require only `DATABASE_URL` |
| If `CORS_ORIGINS` is unset, Compose passes an empty string, which the validation rejects | [docker-compose.yml:20](apps/api/docker-compose.yml#L20) | Allow an empty value in the schema |

`pnpm install` in the repo root also exits with an error on pnpm 12, for the same build-script reason.

## High

### H1. The API allows use without login
**Where:** [aliases.controller.ts](apps/api/src/modules/aliases/aliases.controller.ts), [emails.controller.ts](apps/api/src/modules/emails/emails.controller.ts) · **Tested**

Your notes say the app must not be usable without signing in, but only the frontend enforces this. The API still accepts anonymous alias creation. A user with an expired token also silently creates an ownerless alias that never appears in their dashboard.

**Fix:** Decide on one model (see F1). For login-only, replace `OptionalJwtAuthGuard` with `AuthGuard('jwt')` on all alias and email routes.

### H2. "Create Temporary Email" on the home page is a dead end
**Where:** [Home.tsx:12-29](apps/client/pages/Home.tsx#L12-L29) · **Tested**

For a visitor, the button creates an alias and then redirects to the login page. The alias belongs to nobody and cannot be opened, not even after logging in.

**Fix:** Send visitors to login or registration first, or support a real guest inbox.

### H3. Rate limiting is almost absent, and wrong behind nginx
**Where:** [app.module.ts:27-31](apps/api/src/app.module.ts#L27-L31), [main.ts](apps/api/src/main.ts) · **Tested**

- Only `POST /aliases` is limited. Thirty wrong passwords in a row were all processed, so passwords can be guessed without restriction.
- The proxy address is not evaluated. Behind nginx all visitors count as one IP and share five alias creations per minute.

**Fix:** Register the throttler globally with strict limits for login, registration, name checks and email sending. Set `trust proxy` to your proxy's address, and update `proxy-addr` first (H17). Keep the counters in Redis.

### H4. Downloading emails always fails for logged-in users
**Where:** [Inbox.tsx:107-112](apps/client/pages/Inbox.tsx#L107-L112), [Inbox.tsx:176-178](apps/client/pages/Inbox.tsx#L176-L178) · **Tested**

The download opens a new tab, which does not send the login token. The user sees `{"message":"Access denied","statusCode":403}`. Downloading several emails also triggers popup blockers.

**Fix:** Fetch the file through `api.get(..., { responseType: 'blob' })` and save it. Offer a ZIP for several emails.

### H5. "Pause" does nothing
**Where:** [smtp.service.ts:44-50](apps/api/src/modules/smtp/smtp.service.ts#L44-L50) · **Tested**

The status is stored and displayed, but the mail server never checks `isPaused`. Paused aliases keep receiving emails.

**Fix:** Check `isPaused` on receipt. Decide between silently discarding, as the schema comment says, and rejecting.

### H6. The 10 MB email limit is not enforced
**Where:** [smtp.service.ts:28](apps/api/src/modules/smtp/smtp.service.ts#L28), [smtp.service.ts:74](apps/api/src/modules/smtp/smtp.service.ts#L74) · **Tested**

The library only announces the limit. A 25 MB email was accepted and stored in full. Every email is held in memory, and connections are unlimited, so one sender can exhaust memory and disk.

**Fix:** Abort when the byte count exceeds the limit and answer with code 552. Set `maxClients`, a limit per IP, a maximum number of recipients and a storage quota per alias.

### H7. An email can cover the whole app
**Where:** [EmailViewer.tsx:45-53](apps/client/components/EmailViewer.tsx#L45-L53), [EmailViewer.tsx:184-188](apps/client/components/EmailViewer.tsx#L184-L188) · **Tested**

Scripts are removed, but `style` and `class` are allowed, and the email is rendered directly in the page. A test email with `position:fixed` replaced the entire screen with "Session expired, log in again". Tailwind classes such as `fixed inset-0` work too. This is a ready-made phishing tool.

**Fix:** Render emails in a sandboxed `<iframe sandbox srcdoc>` without `allow-scripts` and `allow-same-origin`, with its own strict Content Security Policy. This also fixes the broken formatting (U6).

### H8. Link protection stays off for later emails
**Where:** [EmailViewer.tsx:38](apps/client/components/EmailViewer.tsx#L38) · **Tested**

After "Enable Links" on one email, links are active in every email opened afterwards, without a warning. Active links also open in the same tab and replace the app.

**Fix:** Set `key={email.id}` on the viewer to reset the state for each email. Give links `target="_blank"` and `rel="noopener noreferrer"`.

### H9. Tracking pixels are loaded automatically
**Where:** [EmailViewer.tsx:45-53](apps/client/components/EmailViewer.tsx#L45-L53) · **Tested**

Remote images load as soon as an email is opened. The sender learns the time and the user's IP address. The README promises protection against exactly this.

**Fix:** Block remote images and CSS `url()` by default, with a "Load images" button per email. An image proxy could follow later.

### H10. "Delete Forever" and expiry do not delete anything
**Where:** [aliases.service.ts:226-239](apps/api/src/modules/aliases/aliases.service.ts#L226-L239), [cleanup.service.ts](apps/api/src/modules/cleanup/cleanup.service.ts) · **Tested**

- Deleting an alias only sets `isActive=false`. Its emails stay in the database and remain readable through the API.
- Calling "extend" on a deleted alias reactivates it.
- Expired aliases also keep their emails, for up to seven days after receipt. The README says they are purged on expiry.
- Aliases, invites and expired verification tokens are never removed.

**Fix:** On deletion and expiry, delete the alias with its emails and keep only the `UsedAddress` entry. Reject changes to inactive aliases. Clean up old tokens and invites.

### H11. Live updates have no access control
**Where:** [emails.gateway.ts:13-43](apps/api/src/modules/gateway/emails.gateway.ts#L13-L43) · **Tested**

Anyone who knows an alias ID can subscribe without logging in and receives the full content of new emails. The IDs are hard to guess, but they appear in URLs and browser history. All origins are allowed.

**Fix:** Check the token on connection and ownership in `join_alias`. Send only ID, sender, subject and time. Restrict the origins.

### H12. The inbox is not real-time
**Where:** [Inbox.tsx:54-58](apps/client/pages/Inbox.tsx#L54-L58) · **Tested**

The home page promises instant delivery over WebSocket. The app opened no WebSocket connection at all and asks for new emails every 30 seconds. The finished `useSocket` hook sits in the unused `apps/client/src` folder (M19).

**Fix:** Move the hook into the live code and send the token with it. Keep polling as a fallback.

### H13. Sessions cannot be revoked
**Where:** [auth.module.ts:26](apps/api/src/modules/auth/auth.module.ts#L26), [jwt.strategy.ts:16-18](apps/api/src/modules/auth/jwt.strategy.ts#L16-L18) · **Tested**

A token is valid for seven days. It still worked after a password change, and it is not checked whether the user still exists. The token is in `localStorage`, where any injected script can read it. Your own plan calls for a 15-minute token and a refresh token in an HttpOnly cookie.

**Fix:** Implement that plan. As a first step, add a `tokenVersion` to the user, increase it on password change, and check it on each request.

### H14. Changing the email address is not protected
**Where:** [settings.service.ts:58-78](apps/api/src/modules/settings/settings.service.ts#L58-L78) · **Tested**

The new address takes effect at once, without a password and without confirmation. A verification link issued for the old address also marked the new one as verified. In the test, `ceo@bigcorp.test` became "verified" without access to that mailbox.

**Fix:** Ask for the password, store the address as pending, confirm it by a link to the new address, and notify the old one. Bind each token to an address.

### H15. By default, no mail arrives from the internet
**Where:** [docker-compose.yml:11](apps/api/docker-compose.yml#L11), [smtp.service.ts:112](apps/api/src/modules/smtp/smtp.service.ts#L112) · **From code**

Mail servers deliver to port 25. The container publishes port 578, and the instructions mention no redirect. The port setting is also ambiguous: `SMTP_PORT`, `SMTP_INCOMING_PORT` and the fallback 578 compete, and only the first is in the schema.

**Fix:** Publish `25:2525`, use one variable, and document it.

### H16. Database changes are applied without migrations
**Where:** [entrypoint.sh:8-10](apps/api/entrypoint.sh#L8-L10) · **From code**

Each start runs `prisma db push` against production. There are no migration files, so there is no history or controlled upgrade. A risky schema change stops the container in a restart loop.

**Fix:** Create an initial migration, commit it, and use `prisma migrate deploy`.

### H17. No working tests, and outdated dependencies
**Tested**

| Check | Result |
| --- | --- |
| API unit tests | 1 of 2 fails, because the mock lacks `user.count` |
| API end-to-end tests | Do not start: `test/jest-e2e.json` is missing. Several also expect old behaviour such as `access_token` and a 10-minute lifetime. |
| Client tests | All 23 fail. There is no `test` script or browser environment configured. |
| Lint | Does not start: no ESLint configuration |
| Client type check | 44 errors |
| CI | None |

`pnpm audit --prod` reports 3 critical and 67 high advisories. Many do not affect this app, and two of the critical ones exist only because `vitest` is listed as a production dependency. Update these first, as they handle untrusted input: `smtp-server`, `mailparser`, `socket.io` (with `ws` and `engine.io`), `dompurify`, `axios`, `react-router-dom`, and `express` (with `proxy-addr`).

**Fix:** Repair the tests, update the packages, move test tools to `devDependencies`, and run type check, lint, tests and build in CI.

## Medium

| ID | Problem | Where | Fix | Basis |
| --- | --- | --- | --- | --- |
| M1 | **Addresses are case-sensitive.** `Alice@…` is rejected although `alice@…` exists, and `Case` and `case` can be created as separate aliases. | [smtp.service.ts:37-42](apps/api/src/modules/smtp/smtp.service.ts#L37-L42), [aliases.service.ts:36](apps/api/src/modules/aliases/aliases.service.ts#L36) | Convert to lower case when creating, checking and receiving | Tested |
| M2 | **Temporary errors become permanent rejections.** If the database is briefly unavailable, the sender gets code 550 instead of 451 and gives up. Codes also appear twice (`550 550 …`). | [smtp.service.ts:44-61](apps/api/src/modules/smtp/smtp.service.ts#L44-L61) | Set `err.responseCode` instead of writing the code in the text | Double code tested, rest from code |
| M3 | **Emails vanish after 7 days even if the alias lives for 90.** The user is not told. | [cleanup.service.ts:25-40](apps/api/src/modules/cleanup/cleanup.service.ts#L25-L40) | Tie retention to the alias, or show the limit clearly | From code |
| M4 | **One invite can be used several times.** Three simultaneous registrations with one invite all succeeded. | [auth.controller.ts:30-55](apps/api/src/modules/auth/auth.controller.ts#L30-L55) | Redeem the invite and create the user in one transaction | Tested |
| M5 | **An expired session looks like data loss.** The token is deleted, but the UI stays logged in and the dashboard shows "You don't have any active aliases yet". | [axios.ts:23-32](apps/client/api/axios.ts#L23-L32), [Dashboard.tsx:49-51](apps/client/pages/Dashboard.tsx#L49-L51) | Log out properly on 401 and show load errors. The unused `src` version already does the logout. | From code |
| M6 | **Invalid input causes server errors.** `DELETE /emails` without `ids` and `isRead: "x"` both return 500. | [emails.controller.ts:27](apps/api/src/modules/emails/emails.controller.ts#L27), [emails.controller.ts:53](apps/api/src/modules/emails/emails.controller.ts#L53) | Add DTO classes with UUID validation and a maximum count | Tested |
| M7 | **A newly opened email is reported as unread.** The API returns the state from before it was marked, so the button offers "Mark as read" for an email that is already read. | [emails.service.ts:54-62](apps/api/src/modules/emails/emails.service.ts#L54-L62) | Return the updated record | Tested |
| M8 | **Pausing hides the unread badge** until the next reload, because the response has no count. | [Dashboard.tsx:147-152](apps/client/pages/Dashboard.tsx#L147-L152) | Merge the response: `{ ...a, ...response.data }` | API tested, UI from code |
| M9 | **Deleted emails stay selected.** "Delete (1)" remains, and the next bulk delete fails completely because one ID no longer exists. | [Inbox.tsx:163-174](apps/client/pages/Inbox.tsx#L163-L174), [emails.service.ts:114-125](apps/api/src/modules/emails/emails.service.ts#L114-L125) | Remove the ID from the selection and let the API skip missing IDs | Selection tested, failure from code |
| M10 | **Fast clicks can show the wrong email.** A slow response for the first email overwrites the second. | [Inbox.tsx:134-147](apps/client/pages/Inbox.tsx#L134-L147) | Ignore or cancel outdated requests | From code |
| M11 | **No limits on quantity.** Aliases per user are unlimited, and email lists are loaded without paging. | [aliases.service.ts:31](apps/api/src/modules/aliases/aliases.service.ts#L31), [emails.service.ts:27](apps/api/src/modules/emails/emails.service.ts#L27) | Add a quota per user and cursor paging | From code |
| M12 | **Two people choosing the same name at once** causes a 500 error instead of "already taken". | [aliases.service.ts:35-79](apps/api/src/modules/aliases/aliases.service.ts#L35-L79) | Catch the unique-constraint error and return 409 | From code |
| M13 | **`POST /auth/resend-verification` sends nothing** but reports success, and it invalidates earlier links. The verification logic exists twice. | [auth.controller.ts:71-82](apps/api/src/modules/auth/auth.controller.ts#L71-L82) | Remove the route and keep one implementation | Tested |
| M14 | **Verification emails can be sent to strangers.** Change your address to theirs and request a link. The 60-second wait exists only in the browser. | [settings.service.ts:80-119](apps/api/src/modules/settings/settings.service.ts#L80-L119) | Enforce the wait on the server | From code |
| M15 | **Weak account rules.** Passwords need only 6 characters, account emails are case-sensitive, and registration and login timing reveal whether an account exists. | [auth.dto.ts](apps/api/src/modules/auth/dto/auth.dto.ts), [auth.service.ts:13-20](apps/api/src/modules/auth/auth.service.ts#L13-L20) | Require 10 or more characters, normalize emails, always run the hash comparison | From code |
| M16 | **Missing web protection.** With no `CORS_ORIGINS`, every website is allowed. There are no security headers. | [main.ts:11-19](apps/api/src/main.ts#L11-L19) | Default to `CLIENT_URL`, add `helmet` and a Content Security Policy | CORS tested |
| M17 | **The nginx example does not fit.** It lacks WebSocket forwarding, points to port 64574 instead of 3010, and allows preflight requests from any origin. The folder is misspelled `ngnix`. | [minutemail.config](apps/api/ngnix/minutemail.config) | Add the `Upgrade` headers, correct the port, leave CORS to the API | From code |
| M18 | **Private inboxes could become public.** Aliases without an owner are open to anyone with the ID. If a user is deleted, their aliases become ownerless. Any logged-in user can also extend guest aliases. | [schema.prisma](apps/api/prisma/schema.prisma), [aliases.service.ts:170-191](apps/api/src/modules/aliases/aliases.service.ts#L170-L191) | Use `onDelete: Cascade` before adding account deletion, and give guest aliases a secret | Extension tested, rest from code |
| M19 | **A second, unused client exists** in `apps/client/src`. It imports missing files and causes type errors, yet contains better versions of some parts. | [apps/client/src](apps/client/src) | Move over the socket hook, toasts, copy button and mobile view, then keep one tree | Tested |
| M20 | **Tailwind loads from a CDN at runtime.** An outside script runs in a page that holds the login token, and the design breaks if the CDN is down. The page also has an unneeded import map and links a missing `index.css`. | [index.html](apps/client/index.html) | Install Tailwind as a build dependency and remove the leftovers | Tested |
| M21 | **Operational gaps.** `/status` always says `ok` with HTTP 200, even without a database. There are no health checks, the container runs as root, shutdown hooks are off, and `InvitesModule` and `SettingsModule` open extra database pools. Redis is used only for the status page. | [status.controller.ts](apps/api/src/modules/status/status.controller.ts), [Dockerfile](apps/api/Dockerfile), [main.ts](apps/api/src/main.ts) | Return 503 on failure, add health checks and `USER node`, call `enableShutdownHooks()`, use the global `PrismaModule` | From code |
| M22 | **Mail handling details.** Sender IPs and aliases are logged. Downloaded `.eml` files are rebuilt with wrong headers, and plain text is labelled as HTML. Outgoing mail on port 465 cannot work because `secure` is always `false`. | [smtp.service.ts](apps/api/src/modules/smtp/smtp.service.ts), [emails.service.ts:84-107](apps/api/src/modules/emails/emails.service.ts#L84-L107), [email-sender.service.ts:14](apps/api/src/modules/email-sender/email-sender.service.ts#L14) | Reduce logging, store the original message, set `secure` by port | From code |
| M23 | **Contradictory documentation and defaults.** The README says MIT, `LICENSE` is GPLv3, and the API package says `UNLICENSED`. It refers to missing files (`backend/`, `gen-dkim.js`, a root Compose file, `PRISMA_MIGRATION.md`). The client README is an AI Studio template. Client and API both default to port 3000. | [README.md](README.md), [apps/client/README.md](apps/client/README.md) | Choose one license, rewrite the setup guide, add a client `.env.example` | From code |

---

# 2. Features

## What exists today

| Feature | Status |
| --- | --- |
| Register and log in | Works, but a reload logs out (C4) |
| Random and custom aliases | Works |
| Name availability check | Works, with a misleading interim state (U5) |
| Receive emails over SMTP | Works, with the serious bug C1. No attachments. |
| Extend alias lifetime | Works, up to 90 days |
| Read, mark as read, delete, bulk delete | Works, with small bugs (M7, M9) |
| Unread count | Works, with a small bug (M8) |
| Automatic cleanup | Partial (H10) |
| Safe HTML view | Partial (H7, H8, H9) |
| Change password or email | Works, but insecure (H13, H14) |
| Email verification | Works, but has no effect anywhere |
| Pause alias | **Does not work** (H5) |
| Download email | **Does not work** (H4) |
| Real-time inbox | **Not connected** (H12) |
| Invites | **Do not work from the UI** (C7) |
| Guest use | **Does not work** (H2) |

## Missing features

| ID | Feature | Why | Priority |
| --- | --- | --- | --- |
| F1 | **A clear guest model** | Notes, home page and API contradict each other. Recommendation: login-only, as your notes say. If you want guests, give each guest alias its own secret token. | High |
| F2 | **Attachments** | They are discarded without notice, and the sender is told delivery succeeded. An email with only a PDF appears empty. Store them with a size limit, show them, and support inline images. | High |
| F3 | **Password reset** | There is no way back into an account. The email template already exists, but the route and page are missing. | High |
| F4 | **Client deployment** | There is no Dockerfile, web server or Compose service for the frontend. One Compose file should start everything. | High |
| F5 | **Account deletion and data export** | Needed for GDPR requests. Fix M18 first. | High |
| F6 | **Privacy policy and imprint pages** | Your README says these are required for public use in Germany, but the pages do not exist. | High if public |
| F7 | **Admin area** | An admin can only manage invites. Useful: user list, lock account, storage use, system status. | Medium |
| F8 | **Search and filters** | By sender, subject and unread, plus search in the dashboard. | Medium |
| F9 | **Several domains** | Disposable domains get blocked by websites. A choice of domains keeps the service usable. | Medium |
| F10 | **Two-factor login** | Useful at least for the admin. | Low |

## Improvements to existing features

| ID | Improvement | Benefit | Priority |
| --- | --- | --- | --- |
| F11 | **Choose the lifetime when creating an alias** (10 minutes, 1 hour, 1 day, 1 week) | Currently always 1 hour, although the product is called "10-Min Mail" | High |
| F12 | **Detect verification codes** and offer "Copy code" in the list | The most common use of a disposable inbox, done in one click | High |
| F13 | **Desktop notification, sound and unread count in the tab title** | Users usually wait in another tab | Medium |
| F14 | **Notes for aliases**, such as "Netflix trial" | Random names are hard to tell apart | Medium |
| F15 | **Show headers, original source and SPF/DKIM result** | Helps to recognise forged senders | Medium |
| F16 | **Warn before expiry and allow a short recovery period** | An alias currently disappears without notice | Medium |
| F17 | **Give verification a purpose**, for example for longer lifetimes | It has no effect today | Medium |
| F18 | **Extend from the dashboard with all options** | Only +1 hour is possible there | Low |
| F19 | **Forwarding, API keys and webhooks** | Useful for automated tests and power users | Low |

---

# 3. UI/UX

## High

| ID | Problem | Suggestion | Basis |
| --- | --- | --- | --- |
| U1 | **Opening an email on a phone appears to do nothing.** The content opens below the list, off screen (882 px down on a 667 px display). [Inbox.tsx:216-243](apps/client/pages/Inbox.tsx#L216-L243) | Show either list or email on small screens, with a back button. The unused `src/pages/Inbox.tsx` already does this. | Tested |
| U2 | **The header breaks on phones.** "10-Min Mail" wraps onto three lines and is cut off. [Layout.tsx:18-55](apps/client/components/Layout.tsx#L18-L55) | Show icons only or a menu on small screens, and stop the logo from wrapping | Tested |
| U3 | **The dashboard table does not fit on phones.** Status and all actions are hidden to the right. [Dashboard.tsx:208-297](apps/client/pages/Dashboard.tsx#L208-L297) | Show each alias as a card below 640 px | Tested |
| U4 | **No copy button in the dashboard.** Copying the address is the main task, but it requires opening the inbox. | Add a copy button to each row and copy new aliases right after creation | Tested |
| U5 | **Taken names are first shown as "✓ Alias available".** This appears before the check runs, and also if the check fails. [Dashboard.tsx:384-386](apps/client/pages/Dashboard.tsx#L384-L386) | Show it only after a confirmed answer, and keep the button disabled until then | Tested |
| U6 | **Emails lose their formatting.** Headings appear as normal text and lists have no bullets, because the `prose` classes need a plugin that is not loaded. All tables get borders, which breaks newsletters. [EmailViewer.tsx:230-247](apps/client/components/EmailViewer.tsx#L230-L247) | Solved by the iframe from H7 | Headings and lists tested, tables from code |
| U7 | **Button-style links do not respond.** With links disabled, clicking text or an image inside a link shows no dialog. [EmailViewer.tsx:72-81](apps/client/components/EmailViewer.tsx#L72-L81) | Use `target.closest('a')` | Tested |

## Medium

| ID | Problem | Suggestion | Basis |
| --- | --- | --- | --- |
| U8 | **A wrong password shows only "Unauthorized".** [Login.tsx:33](apps/client/pages/Login.tsx#L33) | "Email or password is incorrect" | Tested |
| U9 | **Feedback is inconsistent.** Some errors use browser `alert()`, others only the console. Creating, copying or revoking an invite gives no feedback. | Use toasts everywhere. `react-hot-toast` is already installed. | From code |
| U10 | **Emails are deleted at once, without confirmation or undo.** | Toast with "Undo" for a few seconds, plus confirmation for bulk deletion | From code |
| U11 | **Nothing happens when an alias expires.** The inbox stays open, and the dashboard still says "Active". | Show an expired state with options to extend or create a new alias | From code |
| U12 | **Time text touches the timer ring.** "59m 51s" is 59 px wide in a 54 px space. [CircularProgressTimer.tsx:14-18](apps/client/components/CircularProgressTimer.tsx#L14-L18) | Use a larger ring, or put the text beside it | Tested |
| U13 | **New aliases look alarming at once.** Below one hour the dashboard shows red, and the default lifetime is one hour. | Red below 5 minutes, amber below 15 | Tested |
| U14 | **The app is hard to use by keyboard and screen reader.** Email rows are not focusable, checkboxes have no role or state, icon buttons and the dialog lack labels, and focus is not kept in dialogs. | Use real buttons and checkboxes, add `aria-label`, and use an accessible dialog component | From code |
| U15 | **Low contrast.** Light grey text (`slate-400`) on white is about 2.6:1, while 4.5:1 is recommended. | Use `slate-500` or darker | From code |
| U16 | **The footer wastes space.** It is always visible (about 70 px) and leaves little room for emails, especially on phones. | Show it on the home page only | Tested |
| U17 | **Users lose their place.** After login they always reach the dashboard, not the page they wanted. Unknown addresses show a blank page. | Use the stored `location.state.from`, and add a 404 page and an error boundary | 404 tested, rest from code |
| U18 | **Settings overflow on phones.** Values are cut off at the right edge. Labels are not linked to their fields. | Let the content shrink, stack the invite form, and use the shared `Input` component | Overflow tested, labels from code |

## Low

| ID | Problem | Suggestion |
| --- | --- | --- |
| U19 | **Home page text is wrong**: "10 minutes for guests, up to 1 week". Actual values are 1 hour and 90 days. Logged-in users also see the marketing page. | Correct the text and send logged-in users to the dashboard |
| U20 | **Two product names**: "MinuteMail" in the repo and emails, "10-Min Mail" in the app | Choose one |
| U21 | **Dialogs leave a white strip at the top**, because they inherit the page's spacing. They also do not close on a background click. | Render dialogs through a portal |
| U22 | **"Copied" appears even if copying failed**, for example without HTTPS | Wait for the result. The unused `CopyButton` handles this. |
| U23 | **"No content" flashes** while an email loads, and emails of size 0 show a stray "0" | Show a loading state and use `sizeBytes > 0` |
| U24 | **Senders are cut off** in the list: `"Shop Support" <supp…` | Show the name, and the address on hover or in the email |
| U25 | **No dark mode, favicon or German version**, and password fields lack `autocomplete` hints and a "show" option | Add step by step |

---

# Recommended order

1. **Now, especially if a server is running:** C1, C2, C3 and C5. Delete the test account and check whether someone already claimed `admin@` or similar names.
2. **Make it usable:** C4, C6, C7, C8, H2, H4, H5 and H15.
3. **Secure it before public use:** H1, H3, H6 to H11, H13, H14 and the package updates in H17.
4. **Make it safe to change:** remove the duplicate client (M19), add migrations (H16), and get tests and CI running (H17).
5. **Improve daily use:** real-time inbox (H12), phone layout (U1 to U3), copy button (U4), attachments (F2), password reset (F3), lifetime choice (F11) and code detection (F12).
6. **Then** the remaining medium and low findings.
