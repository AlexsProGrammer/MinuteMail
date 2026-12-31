import { test, expect } from '@playwright/test';
import nodemailer from 'nodemailer';

test('create an address, receive a mail, read and delete it', async ({ page, request, baseURL }) => {
  const external: string[] = [];
  const pageErrors: string[] = [];
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (url.protocol.startsWith('http') && url.origin !== baseURL) external.push(r.url());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  const user = { email: `browser_${Date.now()}@example.com`, password: 'password123' };
  expect((await request.post('/api/auth/register', { data: user })).ok()).toBe(true);

  // Log in
  await page.goto('/#/login');
  await page.getByLabel('Email Address').fill(user.email);
  await page.getByLabel('Password').fill(user.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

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

  // Delete the email, then the alias
  await page.getByTitle('Delete email').click();
  await expect(page.getByText('Browser test mail')).toHaveCount(0);
  await page.getByRole('link', { name: 'Dashboard' }).click();
  await page.getByTitle('Delete', { exact: true }).click();
  await page.getByRole('button', { name: 'Delete Forever' }).click();
  await expect(page.getByText(address)).toHaveCount(0);

  // Log out
  await page.getByRole('button', { name: 'Logout' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible();

  await page.goto('/#/nope');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();

  expect(external).toEqual([]);
  expect(pageErrors).toEqual([]);
});
