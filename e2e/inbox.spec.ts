import { test, expect, type Page } from '@playwright/test';
import nodemailer from 'nodemailer';

const mailer = () =>
  nodemailer.createTransport({ host: '127.0.0.1', port: Number(process.env.SMTP_PORT), ignoreTLS: true });

/** Registers, logs in, creates an address and opens its inbox. */
async function openInbox(page: Page, baseURL: string) {
  const user = { email: `inbox_${Date.now()}_${Math.floor(Math.random() * 1e6)}@example.com`, password: 'password123' };
  const headers = { Origin: baseURL, 'X-Forwarded-For': `203.4.${Date.now() % 250}.${Math.ceil(Math.random() * 250)}` };
  expect((await page.request.post('/api/auth/register', { data: user, headers })).ok()).toBe(true);
  expect((await page.request.post('/api/auth/login', { data: user, headers })).ok()).toBe(true);
  const alias = await (await page.request.post('/api/aliases', { data: {}, headers })).json();
  await page.goto(`/#/inbox/${alias.id}`);
  await expect(page.getByText('Live', { exact: true })).toBeVisible();
  const send = (subject: string, from = 'sender@example.com') =>
    mailer().sendMail({ from, to: alias.address, subject, text: `Text of ${subject}` });
  return { alias, send };
}

/** The entry of the list; the viewer repeats the subject as a heading. */
const entry = (page: Page, subject: string) => page.locator('[data-subject]', { hasText: new RegExp(`^${subject}$`) });
const row = (page: Page, subject: string) => page.getByRole('listitem').filter({ has: entry(page, subject) });
const heading = (page: Page, subject: string) => page.getByRole('heading', { name: subject, exact: true });
const select = (page: Page, subject: string) => row(page, subject).getByRole('checkbox').check();

test('a new email appears within two seconds, over one connection and without polling', async ({ page, baseURL }) => {
  const sockets: string[] = [];
  const requests: string[] = [];
  page.on('websocket', (socket) => sockets.push(socket.url()));
  const { send } = await openInbox(page, baseURL!);
  await page.waitForTimeout(500);
  page.on('request', (request) => requests.push(new URL(request.url()).pathname));

  const started = Date.now();
  await send('Instant');
  await expect(entry(page, 'Instant')).toBeVisible({ timeout: 2000 });
  expect(Date.now() - started).toBeLessThan(2000);
  await page.waitForTimeout(1000);
  expect(requests).toEqual([]);
  // The one that React StrictMode would add does not exist in the built app.
  expect(sockets).toHaveLength(1);

  await entry(page, 'Instant').click();
  await expect(page.getByTitle('Mark as unread')).toBeVisible();
  await expect(page.getByText('Text of Instant')).toBeVisible();
});

test('an email sent while the connection is down appears exactly once', async ({ page, baseURL }) => {
  let online = true;
  const open: { close: () => Promise<void> }[] = [];
  await page.routeWebSocket(/\/socket\.io\//, (socket) => {
    if (!online) return void socket.close();
    socket.connectToServer();
    open.push(socket);
  });
  // The fallback of the client must not get through either.
  await page.route(/\/socket\.io\//, (route) => (online ? route.continue() : route.abort()));
  const { send } = await openInbox(page, baseURL!);

  online = false;
  await Promise.all(open.splice(0).map((socket) => socket.close()));
  await expect(page.getByText('Connecting…')).toBeVisible();
  await send('While away');
  await page.waitForTimeout(500);
  await expect(entry(page, 'While away')).toHaveCount(0);

  online = true;
  await expect(page.getByText('Live', { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(entry(page, 'While away')).toHaveCount(1);
  await page.waitForTimeout(500);
  await expect(entry(page, 'While away')).toHaveCount(1);
});

test('reading and deleting in one tab changes the other', async ({ page, context, baseURL }) => {
  const { alias, send } = await openInbox(page, baseURL!);
  await send('Shared');
  const other = await context.newPage();
  await other.goto(`/#/inbox/${alias.id}`);
  const dashboard = await context.newPage();
  await dashboard.goto('/#/dashboard');
  const badge = dashboard.getByRole('button', { name: new RegExp(`^${alias.address}`) });
  await expect(badge).toContainText('1');
  await expect(other.getByText('1 unread')).toBeVisible();

  await entry(page, 'Shared').click();
  await expect(page.getByText('Text of Shared')).toBeVisible();
  await expect(other.getByText('1 unread')).toHaveCount(0);
  await expect(badge).toHaveText(alias.address);

  await entry(other, 'Shared').click();
  await expect(other.getByText('Text of Shared')).toBeVisible();
  await page.getByTitle('Delete email').click();
  await expect(entry(other, 'Shared')).toHaveCount(0);
  await expect(other.getByText('Select an email to view')).toBeVisible();

  // Undoing brings it back in both, with its read state
  await page.getByRole('button', { name: 'Undo' }).click();
  for (const tab of [page, other]) {
    await expect(entry(tab, 'Shared')).toHaveCount(1);
    await expect(tab.getByText('1 unread')).toHaveCount(0);
  }
});

test('a slow answer for an earlier email does not replace the later one', async ({ page, baseURL }) => {
  const { send } = await openInbox(page, baseURL!);
  await send('Slow A');
  await send('Fast B');
  let release!: () => void;
  const held = new Promise<void>((done) => (release = done));
  let first = true;
  await page.route(/\/api\/emails\/[0-9a-f-]{36}$/, async (route) => {
    if (first) {
      first = false;
      await held;
    }
    await route.continue().catch(() => {}); // cancelled by the page
  });

  await entry(page, 'Slow A').click();
  await expect(page.getByRole('status', { name: 'Loading email' })).toBeVisible();
  await expect(page.getByText('This email has no content')).toHaveCount(0);
  await entry(page, 'Fast B').click();
  await expect(page.getByText('Text of Fast B')).toBeVisible();
  release();
  await page.waitForTimeout(500);
  await expect(heading(page, 'Fast B')).toBeVisible();
  await expect(page.getByText('Text of Slow A')).toHaveCount(0);
});

test('deleting one of the selected emails, then the selection', async ({ page, baseURL }) => {
  const { send } = await openInbox(page, baseURL!);
  await send('One');
  await send('Two', '"service@bank.test" <other@evil.test>');
  await expect(row(page, 'Two').getByText('service@bank.test')).toBeVisible();
  await entry(page, 'Two').click();
  await expect(page.getByRole('alert').filter({ hasText: 'other@evil.test' })).toBeVisible();

  await select(page, 'One');
  await select(page, 'Two');
  await row(page, 'One').hover();
  await row(page, 'One').getByTitle('Delete').click();
  await expect(entry(page, 'One')).toHaveCount(0);
  await page.getByRole('button', { name: 'Delete (1)' }).click();
  await expect(entry(page, 'Two')).toHaveCount(0);
  await expect(page.getByText('Waiting for emails...')).toBeVisible();
  await expect(page.getByText(/Failed|not found/i)).toHaveCount(0);
});

test('downloads one and several emails, and asks before deleting many', async ({ page, baseURL }) => {
  const { send } = await openInbox(page, baseURL!);
  for (let i = 1; i <= 10; i++) await send(`Mail ${i}`);
  await expect(entry(page, 'Mail 10')).toBeVisible();

  await row(page, 'Mail 1').hover();
  let download = page.waitForEvent('download');
  await row(page, 'Mail 1').getByTitle('Download').click();
  expect((await download).suggestedFilename()).toMatch(/^\d{4}-\d\d-\d\d_Mail_1\.eml$/);

  await page.getByRole('checkbox', { name: 'Select all messages' }).check();
  download = page.waitForEvent('download');
  await page.getByTitle('Download 10 selected').click();
  expect((await download).suggestedFilename()).toBe('emails.zip');

  await page.getByRole('button', { name: 'Delete (10)' }).click();
  await expect(page.getByRole('dialog')).toContainText('10 emails');
  await page.getByRole('button', { name: 'Delete 10 emails' }).click();
  await expect(page.getByText('10 emails deleted')).toBeVisible();
  await expect(entry(page, 'Mail 10')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('10 messages')).toBeVisible();
});

test('an unknown address says so', async ({ page, baseURL }) => {
  await openInbox(page, baseURL!);
  await page.goto('/#/inbox/00000000-0000-0000-0000-000000000000');
  await expect(page.getByRole('heading', { name: 'This address does not exist' })).toBeVisible();
});

test('the code of a new email is copied with one click, which reads the email', async ({ page, context, baseURL }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const { alias } = await openInbox(page, baseURL!);
  await mailer().sendMail({
    from: 'sender@example.com',
    to: alias.address,
    subject: 'Confirm',
    text: 'Your verification code is 482913.',
  });
  await expect(page.getByText('1 unread')).toBeVisible();

  await row(page, 'Confirm').getByRole('button', { name: 'Copy 482913' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('482913');
  await expect(page.getByText('1 unread')).toHaveCount(0);
  // Also offered in the notification of the new email.
  await expect(page.getByText(/New code from/)).toBeVisible();
});

test('an email with only a PDF shows the PDF', async ({ page, baseURL }) => {
  const { alias } = await openInbox(page, baseURL!);
  await mailer().sendMail({
    from: 'sender@example.com',
    to: alias.address,
    subject: 'Invoice',
    attachments: [{ filename: 'invoice.pdf', content: '%PDF-1.4' }],
  });
  await entry(page, 'Invoice').click();
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download invoice.pdf' }).click();
  expect((await download).suggestedFilename()).toBe('invoice.pdf');
  await expect(page.getByText('This email has no content')).toHaveCount(0);
});

test('details show the headers and the original', async ({ page, baseURL }) => {
  const { send } = await openInbox(page, baseURL!);
  await send('Headers');
  await entry(page, 'Headers').click();
  await expect(page.locator('[data-sender-check]')).toHaveText('Not checked');
  await page.getByRole('button', { name: 'Details' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Subject:')).toBeVisible();
  await dialog.getByRole('button', { name: 'Show original' }).click();
  await expect(dialog.getByLabel('Original email')).toContainText('Text of Headers');
});
