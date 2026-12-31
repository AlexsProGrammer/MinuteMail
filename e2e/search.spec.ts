import { test, expect, type Page } from '@playwright/test';
import nodemailer from 'nodemailer';

const mailer = () =>
  nodemailer.createTransport({ host: '127.0.0.1', port: Number(process.env.SMTP_PORT), ignoreTLS: true });

/** Registers, logs in and creates an address. */
async function setUp(page: Page, baseURL: string) {
  const user = { email: `search_${Date.now()}_${Math.floor(Math.random() * 1e6)}@example.com`, password: 'password123' };
  const headers = { Origin: baseURL, 'X-Forwarded-For': `203.6.${Date.now() % 250}.${Math.ceil(Math.random() * 250)}` };
  expect((await page.request.post('/api/auth/register', { data: user, headers })).ok()).toBe(true);
  expect((await page.request.post('/api/auth/login', { data: user, headers })).ok()).toBe(true);
  const alias = await (await page.request.post('/api/aliases', { data: {}, headers })).json();
  const send = (subject: string, text = `Text of ${subject}`, attach = false) =>
    mailer().sendMail({
      from: 'sender@example.com',
      to: alias.address,
      subject,
      text,
      ...(attach && { attachments: [{ filename: 'a.txt', content: 'x' }] }),
    });
  return { alias, send };
}

const entry = (page: Page, subject: string) => page.locator('[data-subject]', { hasText: new RegExp(`^${subject}$`) });
const searchFor = async (page: Page, label: string, q: string) => {
  await page.getByRole('searchbox', { name: label }).fill(q);
  await page.getByRole('searchbox', { name: label }).press('Enter');
};

test('the inbox is searched and filtered, and "back" returns to what was shown before', async ({ page, baseURL }) => {
  const { alias, send } = await setUp(page, baseURL!);
  await send('Invoice', 'Pay for the walrus');
  await send('Newsletter');
  await send('Photos', 'See the file', true);
  await page.goto(`/#/inbox/${alias.id}`);
  await expect(page.getByText('Live', { exact: true })).toBeVisible();
  await expect(entry(page, 'Photos')).toBeVisible();

  await searchFor(page, 'Search this inbox', 'walrus');
  await expect(page).toHaveURL(/\?q=walrus$/);
  await expect(entry(page, 'Invoice')).toBeVisible();
  await expect(entry(page, 'Newsletter')).toHaveCount(0);

  // A new email appears only if it matches.
  await send('Other news');
  await send('Walrus again');
  await expect(entry(page, 'Walrus again')).toBeVisible();
  await expect(entry(page, 'Other news')).toHaveCount(0);

  // The search stays while an email is open, and after a reload.
  await entry(page, 'Invoice').click();
  await expect(page.getByText('Pay for the walrus')).toBeVisible();
  await expect(page).toHaveURL(/\?q=walrus$/);
  await page.reload();
  await expect(page.getByRole('searchbox', { name: 'Search this inbox' })).toHaveValue('walrus');
  await expect(entry(page, 'Newsletter')).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/\?q=walrus$/);

  await page.goBack();
  await expect(page.getByRole('searchbox', { name: 'Search this inbox' })).toHaveValue('');
  await expect(entry(page, 'Newsletter')).toBeVisible();

  await page.getByRole('checkbox', { name: 'With attachments' }).check();
  await expect(entry(page, 'Newsletter')).toHaveCount(0);
  await expect(entry(page, 'Photos')).toBeVisible();
  await page.getByRole('checkbox', { name: 'With attachments' }).uncheck();
  await page.getByRole('checkbox', { name: 'Unread' }).check();
  await expect(entry(page, 'Invoice')).toHaveCount(0);
  await expect(entry(page, 'Newsletter')).toBeVisible();

  await searchFor(page, 'Search this inbox', 'nothing at all');
  await expect(page.getByText('No matching emails')).toBeVisible();
});

test('the dashboard searches all addresses and filters them', async ({ page, baseURL }) => {
  const { alias, send } = await setUp(page, baseURL!);
  await send('Parcel', 'The pelican brings it');
  await page.goto('/#/dashboard');

  await searchFor(page, 'Search all emails', 'pelican');
  const results = page.getByRole('list', { name: 'Search results' });
  await expect(results.getByRole('link')).toHaveCount(1);
  await expect(results).toContainText(alias.address);
  await results.getByRole('link', { name: /Parcel/ }).click();
  await expect(page.getByText('The pelican brings it')).toBeVisible();

  await page.goBack();
  await expect(page.getByRole('searchbox', { name: 'Search all emails' })).toHaveValue('pelican');
  await expect(results).toContainText('Parcel');

  const filter = page.getByRole('searchbox', { name: 'Filter by address or note' });
  await filter.fill('no-such-address');
  await expect(page.getByText('No address matches.')).toBeVisible();
  await filter.fill(alias.address.slice(0, 6));
  await expect(page.getByRole('button', { name: new RegExp(`^${alias.address}`) })).toBeVisible();
});
