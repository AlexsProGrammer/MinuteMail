import { test, expect, type Page } from '@playwright/test';

async function register(page: Page, baseURL: string) {
  const user = { email: `life_${Date.now()}_${Math.floor(Math.random() * 1e6)}@example.com`, password: 'password123' };
  const headers = { Origin: baseURL, 'X-Forwarded-For': `203.5.${Date.now() % 250}.${Math.ceil(Math.random() * 250)}` };
  expect((await page.request.post('/api/auth/register', { data: user, headers })).ok()).toBe(true);
  expect((await page.request.post('/api/auth/login', { data: user, headers })).ok()).toBe(true);
  return { user, headers };
}

test('an address is warned about, expires and is restored', async ({ page, baseURL }) => {
  const { headers } = await register(page, baseURL!);
  const alias = await (await page.request.post('/api/aliases', { data: {}, headers })).json();
  await page.clock.install();
  await page.goto(`/#/inbox/${alias.id}`);
  await expect(page.getByRole('heading', { name: alias.address })).toBeVisible();

  await page.clock.fastForward('56:00');
  await expect(page.getByText(`${alias.address} expires in`)).toBeVisible();
  await expect(page.getByRole('button', { name: '+1 hour' })).toBeVisible();

  await page.clock.fastForward('05:00');
  await expect(page.getByText('This address expired.')).toBeVisible();
  await page.getByRole('button', { name: 'Restore for 1 hour' }).click();
  await expect(page.getByText('This address expired.')).toHaveCount(0);
});

test('the data can be exported and the account deleted', async ({ page, baseURL }) => {
  const { user, headers } = await register(page, baseURL!);
  await page.request.post('/api/aliases', { data: {}, headers });
  await page.goto('/#/settings');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export my data' }).click();
  expect((await download).suggestedFilename()).toBe('minutemail-export.zip');

  await page.getByRole('button', { name: 'Delete account' }).click();
  await page.getByRole('dialog').getByLabel('Password', { exact: true }).fill(user.password);
  await page.getByRole('button', { name: 'Delete forever' }).click();
  await expect(page.getByText('Your account was deleted.')).toBeVisible();
  expect((await page.request.post('/api/auth/login', { data: user, headers })).status()).toBe(401);
});

test('the privacy page is linked and readable without a login', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Imprint' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Privacy' }).click();
  await expect(page.getByRole('heading', { name: 'Privacy (test)' })).toBeVisible();
  await expect(page.getByText('24 hours after the address expired')).toBeVisible();
});
