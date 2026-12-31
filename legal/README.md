# Legal pages

The app shows `privacy.md` and `imprint.md` from this folder at `/#/privacy` and `/#/imprint`, linked in the footer and readable without a login. A missing file means no link, and the API logs a warning.

```bash
cp legal/privacy.example.md legal/privacy.md
cp legal/imprint.example.md legal/imprint.md
```

Then replace every part in `[square brackets]` and check that the rest is true for your server. The templates are **not legal advice**: write or check the final texts yourself.

In the privacy page, these stand for the settings of your installation: `{{mailDomain}}`, `{{aliasRetention}}`, `{{aliasGraceHours}}`, `{{undoMinutes}}`, `{{sessionDays}}`, `{{sessionIdleDays}}`, `{{tokenDays}}`, `{{inviteDays}}`.

Both files are ignored by Git, because they hold your personal details. Keep a copy with your backups. Changes show up without a restart; after adding a file, reload the app.
