import { test, expect } from '@playwright/test';
import nodemailer from 'nodemailer';

test('create an address, receive a mail, read and delete it', async ({ page, request, baseURL }) => {
  const external: string[] = [];
  const pageErrors: string[] = [];
  // Includes violations of the Content-Security-Policy.
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) pageErrors.push(message.text());
  });
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (url.protocol.startsWith('http') && url.origin !== baseURL) external.push(r.url());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  const user = { email: `browser_${Date.now()}@example.com`, password: 'password123' };
  // An address of its own, so that earlier runs do not count against the rate limit.
  const headers = { Origin: baseURL!, 'X-Forwarded-For': `203.0.${Date.now() % 250}.${Math.ceil(Math.random() * 250)}` };
  expect((await request.post('/api/auth/register', { data: user, headers })).ok()).toBe(true);

  // The home page asks for a login, and creates the address after it
  await page.goto('/');
  await page.getByRole('button', { name: 'Create Temporary Email' }).click();
  await page.getByLabel('Email Address').fill(user.email);
  await page.getByLabel('Password').fill(user.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page.getByRole('heading', { name: /@test\.local/ })).toBeVisible();
  const inboxUrl = page.url();

  // No token is readable by scripts
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, cookie: document.cookie }))).toBe('{"cookie":""}');

  // An inbox link opened while logged out leads there after the login
  await page.getByRole('button', { name: 'Logout' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible();
  await page.goto(inboxUrl);
  await page.getByLabel('Email Address').fill(user.email);
  await page.getByLabel('Password').fill(user.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL(inboxUrl);
  await page.getByRole('link', { name: 'Dashboard' }).click();
  // Remove the first address, so that only one is left below
  await page.getByTitle('Delete', { exact: true }).click();
  await page.getByRole('button', { name: 'Delete Forever' }).click();
  await expect(page.getByRole('button', { name: /@test\.local/ })).toHaveCount(0);

  // Create an alias
  await page.getByRole('button', { name: 'New Alias' }).click();
  await page.getByRole('button', { name: 'Generate Random Alias' }).click();
  const aliasButton = page.getByRole('button', { name: /@test\.local/ });
  const address = (await aliasButton.innerText()).trim();
  await aliasButton.click();
  await expect(page.getByRole('heading', { name: address })).toBeVisible();

  // Receive an email over SMTP
  const mailer = nodemailer.createTransport({ host: '127.0.0.1', port: Number(process.env.SMTP_PORT), ignoreTLS: true });
  await mailer.sendMail({
    from: 'sender@example.com',
    to: address,
    subject: 'Browser test mail',
    text: 'Your code is 4711.',
  });

  // Open it, and it is still there after a reload
  await page.getByRole('button', { name: 'Refresh' }).click();
  await page.getByText('Browser test mail').click();
  await expect(page.getByText('Your code is 4711.')).toBeVisible();
  await page.reload();
  await page.getByText('Browser test mail').click();
  await expect(page.getByText('Your code is 4711.')).toBeVisible();

  // The download works with the session cookie
  const download = await page.context().request.get(
    `/api/emails/${await page.evaluate(async () => {
      const aliases = await (await fetch('/api/aliases')).json();
      return (await (await fetch(`/api/aliases/${aliases[0].id}/emails`)).json())[0].id;
    })}/download`,
  );
  expect(download.ok()).toBe(true);

  // Delete the email, then the alias
  await page.getByTitle('Delete email').click();
  await expect(page.getByText('Browser test mail')).toHaveCount(0);
  await page.getByRole('link', { name: 'Dashboard' }).click();
  await page.getByTitle('Delete', { exact: true }).click();
  await page.getByRole('button', { name: 'Delete Forever' }).click();
  await expect(page.getByText(address)).toHaveCount(0);

  // A session that ended elsewhere leads back to the login
  const elsewhere = await page.context().browser()!.newContext({ baseURL });
  const login = await elsewhere.request.post('/api/auth/login', { data: user, headers });
  expect(login.ok()).toBe(true);
  expect((await elsewhere.request.post('/api/auth/logout-all', { headers })).ok()).toBe(true);
  await elsewhere.close();
  await page.getByRole('button', { name: 'Reload' }).click();
  await expect(page.getByText('Your session has expired')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible();

  // Log out
  await page.getByLabel('Email Address').fill(user.email);
  await page.getByLabel('Password').fill(user.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.getByRole('button', { name: 'Logout' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible();

  await page.goto('/#/nope');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();

  expect(external).toEqual([]);
  expect(pageErrors).toEqual([]);
});
