import { execFileSync } from 'child_process';
import { test, expect } from '@playwright/test';

// The server has no outgoing mail here, like a new installation without it.
const script = (name: string, email: string) =>
  execFileSync('node', [`dist/prisma/${name}.js`, email], { cwd: 'apps/api', encoding: 'utf8' });

test('manage accounts, and reset a password with a link from the command line', async ({ page, request, baseURL }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  const headers = { Origin: baseURL!, 'X-Forwarded-For': `203.1.${Date.now() % 250}.${Math.ceil(Math.random() * 250)}` };
  const admin = { email: `admin_${Date.now()}@example.com`, password: 'password123' };
  const user = { email: `forgetful_${Date.now()}@example.com`, password: 'password123' };
  for (const data of [admin, user]) {
    expect((await request.post('/api/auth/register', { data, headers })).ok()).toBe(true);
  }
  script('admin-promote', admin.email);

  const logIn = async (email: string, password: string) => {
    await page.getByLabel('Email Address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign In' }).click();
  };

  await page.goto('/#/login');
  await expect(page.getByRole('link', { name: 'Forgot your password?' })).toHaveCount(0);
  await logIn(admin.email, admin.password);

  // Users
  await page.getByRole('link', { name: 'Admin' }).click();
  await page.getByLabel('Search by email').fill(user.email);
  const row = page.getByRole('row').filter({ hasText: user.email });
  await row.getByRole('button', { name: 'Lock' }).click();
  await expect(row.getByText('Locked')).toBeVisible();
  await row.getByRole('button', { name: 'Unlock' }).click();
  await expect(row.getByRole('button', { name: 'Lock', exact: true })).toBeVisible();

  // Invites
  await page.getByRole('button', { name: 'Invites' }).click();
  await page.getByRole('button', { name: 'Create Invite' }).click();
  await expect(page.getByText('Invite link created:')).toBeVisible();

  await page.getByRole('button', { name: 'Overview' }).click();
  await expect(page.getByText('Not configured')).toBeVisible();

  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByText('cannot be changed, because this server sends no email')).toBeVisible();
  await page.getByRole('button', { name: 'Logout' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible();

  // Reset the password with the printed link
  const link = script('admin-reset-link', user.email).match(/http\S+/)![0];
  await page.goto(link);
  await page.getByLabel('New Password', { exact: true }).fill('a-new-password');
  await page.getByLabel('Confirm New Password', { exact: true }).fill('a-new-password');
  await page.getByRole('button', { name: 'Set Password' }).click();
  await expect(page.getByText('Your password is changed.')).toBeVisible();
  await page.getByRole('link', { name: 'Log in' }).click();
  await logIn(user.email, 'a-new-password');
  await expect(page.getByRole('button', { name: 'New Alias' })).toBeVisible();

  // Not an admin
  await expect(page.getByRole('link', { name: 'Admin' })).toHaveCount(0);
  await page.goto('/#/admin');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();

  expect(pageErrors).toEqual([]);
});
