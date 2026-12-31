import { test, expect, type Page } from '@playwright/test';
import { Secret, TOTP } from 'otpauth';
import { check, logIn } from './helpers';

/** A code of the authenticator app; "offset" counts steps of 30 seconds. */
const totp = (secret: string, offset = 0) =>
  new TOTP({ secret: Secret.fromBase32(secret) }).generate({ timestamp: Date.now() + offset * 30_000 });

async function signIn(page: Page, email: string, password: string) {
  await page.getByLabel('Email Address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page.getByRole('heading', { name: 'Enter your code' })).toBeVisible();
}

test('set up two-factor login, log in with a code and a recovery code, and switch it off', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const external: string[] = [];
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith(baseURL!)) external.push(request.url());
  });

  const { user } = await logIn(page, baseURL!, 'twofactor');
  await page.goto('/#/settings');
  const card = page.locator('form').filter({ has: page.getByRole('button', { name: 'Set up two-factor login' }) });
  await card.getByLabel('Password to confirm', { exact: true }).fill(user.password);
  await card.getByRole('button', { name: 'Set up two-factor login' }).click();

  // The QR code is made in the browser.
  await expect(page.getByRole('img', { name: 'QR code for the authenticator app' })).toHaveAttribute('src', /^data:image\/png/);
  const secret = (await page.locator('code').innerText()).trim();
  await check(page, 'two-factor-setup');
  await page.getByLabel('Code from the app').fill(totp(secret, -1));
  await page.getByRole('button', { name: 'Turn on' }).click();
  await expect(page.getByText('Two-factor login is on.')).toBeVisible();
  const codes = await page.getByRole('status').getByRole('listitem').allInnerTexts();
  expect(codes).toHaveLength(10);
  await check(page, 'two-factor-codes');
  await page.getByRole('button', { name: 'I saved them' }).click();
  await expect(page.getByText(codes[0])).toHaveCount(0);

  await page.getByRole('button', { name: 'Logout', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible();

  // The password alone opens nothing.
  await signIn(page, user.email, user.password);
  await check(page, 'two-factor-login');
  await page.goto('/#/dashboard');
  await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible();

  await signIn(page, user.email, user.password);
  await page.getByLabel('Authentication code').fill('nonsense');
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByRole('alert')).toHaveText('This code is wrong or was used already');
  await page.getByLabel('Authentication code').fill(totp(secret));
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByRole('button', { name: 'New Alias' })).toBeVisible();

  await page.getByRole('button', { name: 'Logout', exact: true }).click();
  await signIn(page, user.email, user.password);
  await page.getByLabel('Authentication code').fill(codes[0]);
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByRole('button', { name: 'New Alias' })).toBeVisible();

  await page.goto('/#/settings');
  await expect(page.getByText('9 recovery codes left.')).toBeVisible();
  const off = page.locator('form').filter({ has: page.getByRole('button', { name: 'Turn off' }) });
  await off.getByLabel('Password to confirm', { exact: true }).fill(user.password);
  await off.getByLabel('Authentication code').fill(codes[1]);
  await off.getByRole('button', { name: 'Turn off' }).click();
  await expect(page.getByRole('button', { name: 'Set up two-factor login' })).toBeVisible();

  expect(external).toEqual([]);
  expect(pageErrors).toEqual([]);
});
