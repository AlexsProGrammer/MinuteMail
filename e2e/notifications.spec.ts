import { test, expect, type Page } from '@playwright/test';
import nodemailer from 'nodemailer';

const mailer = () =>
  nodemailer.createTransport({ host: '127.0.0.1', port: Number(process.env.SMTP_PORT), ignoreTLS: true });

interface Shown {
  title: string;
  body: string;
}

/**
 * Stands in for the notifications of the system, which a headless browser does not
 * show, and lets a test put the tab into the background.
 */
async function fakeNotifications(page: Page) {
  await page.addInitScript(() => {
    const shown: unknown[] = [];
    let permission = localStorage.getItem('test.permission') ?? 'default';
    class FakeNotification {
      static get permission() {
        return permission;
      }
      static async requestPermission() {
        (window as any).asked = true;
        localStorage.setItem('test.permission', 'granted');
        return (permission = 'granted');
      }
      onclick: (() => void) | null = null;
      constructor(public title: string, options: { body: string }) {
        shown.push({ title, body: options.body, click: () => this.onclick?.() });
      }
      close() {}
    }
    Object.assign(window, { Notification: FakeNotification, shown });
    let hidden = false;
    Object.defineProperty(document, 'hidden', { get: () => hidden });
    (window as any).hide = () => (hidden = true);
  });
}

const shown = (page: Page) =>
  page.evaluate(() => (window as any).shown.map(({ title, body }: Shown) => ({ title, body })) as Shown[]);

test('a new email is noticed in the background, by one tab, without its code', async ({ context, page, baseURL }) => {
  const user = { email: `notify_${Date.now()}@example.com`, password: 'password123' };
  const headers = { Origin: baseURL!, 'X-Forwarded-For': `203.7.${Date.now() % 250}.7` };
  expect((await page.request.post('/api/auth/register', { data: user, headers })).ok()).toBe(true);
  expect((await page.request.post('/api/auth/login', { data: user, headers })).ok()).toBe(true);
  const alias = await (await page.request.post('/api/aliases', { data: {}, headers })).json();
  const send = (subject: string, text: string) =>
    mailer().sendMail({ from: '"GitHub" <noreply@github.com>', to: alias.address, subject, text });

  await fakeNotifications(page);
  await page.goto('/#/settings');
  const button = page.getByRole('button', { name: 'Notify me' });
  await expect(button).toBeVisible();
  expect(await page.evaluate(() => (window as any).asked)).toBeUndefined();
  await button.click();
  await expect(page.getByText('Notifications are on')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Play a sound for new emails' })).not.toBeChecked();

  const other = await context.newPage();
  await fakeNotifications(other);
  await other.goto('/#/dashboard');
  await expect(other.getByText(alias.address)).toBeVisible();
  // Both connections have to stand before an email is sent.
  await page.waitForTimeout(1000);
  for (const tab of [page, other]) await tab.evaluate(() => (window as any).hide());

  await send('Welcome aboard', 'Hello');
  const all = async () => [...(await shown(page)), ...(await shown(other))];
  await expect.poll(all).toEqual([{ title: 'GitHub', body: 'Welcome aboard' }]);
  await expect(page).toHaveTitle('(1) Settings · MinuteMail');
  await expect(other).toHaveTitle('(1) Dashboard · MinuteMail');
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/favicon-unread.svg');

  await send('482913 is your code', 'Your verification code is 482913.');
  await expect.poll(async () => (await all()).length).toBe(2);
  await page.waitForTimeout(1000);
  const notifications = await all();
  expect(notifications).toHaveLength(2);
  expect(notifications).toContainEqual({ title: 'Code from GitHub', body: 'Open MinuteMail to copy it.' });
  expect(JSON.stringify(notifications)).not.toContain('482913');

  // Clicking opens that email.
  const tab = (await shown(page)).length ? page : other;
  await tab.evaluate(() => (window as any).shown[0].click());
  await expect(tab).toHaveURL(new RegExp(`#/inbox/${alias.id}/[0-9a-f-]{36}$`));
  await expect(tab.getByRole('heading', { name: 'Welcome aboard', exact: true })).toBeVisible();
  await expect(tab.locator('link[rel="icon"]')).toHaveAttribute('href', '/favicon-unread.svg');
});

test('where only a service worker may notify, as on phones, it does', async ({ playwright, baseURL, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium can grant the permission to a test.');
  // The small headless browser of the other tests refuses every notification.
  const browser = await playwright.chromium.launch({ channel: 'chromium' });
  const context = await browser.newContext({ baseURL, permissions: ['notifications'] });
  const page = await context.newPage();
  const user = { email: `notify_sw_${Date.now()}@example.com`, password: 'password123' };
  const headers = { Origin: baseURL!, 'X-Forwarded-For': `203.7.${Date.now() % 250}.8` };
  expect((await page.request.post('/api/auth/register', { data: user, headers })).ok()).toBe(true);
  expect((await page.request.post('/api/auth/login', { data: user, headers })).ok()).toBe(true);
  const alias = await (await page.request.post('/api/aliases', { data: {}, headers })).json();
  await page.addInitScript(() => {
    localStorage.setItem('minutemail.notifications', '{"enabled":true,"sound":false}');
    class OnlyInServiceWorker {
      static permission = 'granted';
      constructor() {
        throw new TypeError('Illegal constructor');
      }
    }
    Object.assign(window, { Notification: OnlyInServiceWorker });
    Object.defineProperty(document, 'hidden', { get: () => true });
  });
  await page.goto('/#/dashboard');
  await expect(page.getByText(alias.address)).toBeVisible();
  await page.waitForTimeout(1000);
  await mailer().sendMail({ from: 'sender@example.com', to: alias.address, subject: 'Through the worker', text: 'x' });
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        return (await registration?.getNotifications())?.map(({ body }) => body) ?? [];
      }),
    )
    .toEqual(['Through the worker']);
  await browser.close();
});
