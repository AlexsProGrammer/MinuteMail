import net, { type AddressInfo } from 'net';
import { test, expect, type Page } from '@playwright/test';
import nodemailer from 'nodemailer';

// A pixel, served instead of the images of the "tracker".
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpcmgAAAABJRU5ErkJggg==',
  'base64',
);

// A real server outside of the app: any connection to it gives the email away,
// also one that never becomes a request (preconnect).
let connections = 0;
let server: net.Server;
let outside: string;

test.beforeAll(async () => {
  server = net.createServer((socket) => {
    connections += 1;
    socket.destroy();
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  outside = `127.0.0.1:${(server.address() as AddressInfo).port}`;
});

test.afterAll(() => new Promise((done) => server.close(done)));

/** Logs in, creates an address, delivers the emails and opens the inbox. */
async function openInbox(page: Page, baseURL: string, emails: { subject: string; html?: string; text?: string }[]) {
  const user = { email: `viewer_${Date.now()}_${Math.floor(Math.random() * 1e6)}@example.com`, password: 'password123' };
  const headers = { Origin: baseURL, 'X-Forwarded-For': `203.2.${Date.now() % 250}.${Math.ceil(Math.random() * 250)}` };
  expect((await page.request.post('/api/auth/register', { data: user, headers })).ok()).toBe(true);
  expect((await page.request.post('/api/auth/login', { data: user, headers })).ok()).toBe(true);
  const created = await page.request.post('/api/aliases', { data: {}, headers });
  expect(created.ok()).toBe(true);
  const alias = await created.json();

  const mailer = nodemailer.createTransport({ host: '127.0.0.1', port: Number(process.env.SMTP_PORT), ignoreTLS: true });
  for (const email of emails) {
    await mailer.sendMail({ from: 'sender@example.com', to: alias.address, ...email });
  }
  await page.goto(`/#/inbox/${alias.id}`);
}

// The first match is the one in the list; the viewer repeats the subject.
const open = (page: Page, subject: string) => page.getByText(subject, { exact: true }).first().click();
const frameOf = (page: Page) => page.frameLocator('iframe[title="Email content"]');
const dialog = (page: Page) => page.getByRole('dialog');
const closeDialog = async (page: Page) => {
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog(page)).toHaveCount(0);
};

test('an email cannot run code or cover the app', async ({ page, baseURL }) => {
  const alerts: string[] = [];
  page.on('dialog', (d) => {
    alerts.push(d.message());
    void d.dismiss();
  });
  await openInbox(page, baseURL!, [
    {
      subject: 'Attack',
      html: `<p>Hello</p>
        <script>alert('script')</script>
        <img src="data:image/png;base64,broken" onerror="alert('onerror')">
        <svg onload="alert('svg')"></svg>
        <a href="javascript:alert('link')">bad link</a>
        <meta http-equiv="refresh" content="0;url=http://${outside}/refresh">
        <div style="position:fixed;top:0;left:0;width:100vw;height:100vh;background:red;z-index:2147483647">overlay</div>`,
    },
  ]);
  await open(page, 'Attack');
  await expect(frameOf(page).getByText('overlay')).toBeVisible();
  await frameOf(page).getByText('bad link').click({ force: true });
  await expect(dialog(page)).toHaveCount(0);

  const frame = page.locator('iframe[title="Email content"]');
  await expect(frame).toHaveAttribute('sandbox', 'allow-same-origin allow-popups allow-popups-to-escape-sandbox');
  // The header of the app stays usable.
  await page.getByRole('link', { name: 'Dashboard' }).click({ timeout: 5000 });
  await expect(page).toHaveURL(/dashboard/);
  expect(alerts).toEqual([]);
});

test('opening an email contacts nobody until images are loaded', async ({ page, context, baseURL }) => {
  const loaded: string[] = [];
  await context.route('https://tracker.test/**', (route) => {
    loaded.push(new URL(route.request().url()).pathname);
    return route.fulfill({ contentType: 'image/png', body: PNG });
  });

  const tracking = (base: string) => `
    <html><head>
      <link rel="preconnect" href="${base}">
      <link rel="dns-prefetch" href="${base}">
      <link rel="stylesheet" href="${base}/link.css">
      <style>@import url(${base}/import.css);
        @font-face { font-family: spy; src: url(${base}/font.woff) }
        .spy { font-family: spy; background-image: url(${base}/css.png) }</style>
    </head><body background="${base}/body.png">
      <p class="spy">Newsletter</p>
      <img alt="one" src="${base}/img.png">
      <img alt="two" srcset="${base}/srcset.png 1x">
      <table><tr><td background="${base}/background.png">cell</td></tr></table>
      <div style="width:10px;height:10px;background:url(${base}/inline.png)"></div>
      <video poster="${base}/poster.png"></video>
    </body></html>`;

  await openInbox(page, baseURL!, [
    { subject: 'Second', html: tracking('https://tracker.test/second') },
    { subject: 'Unencrypted', html: tracking(`http://${outside}`) },
    { subject: 'Local', html: tracking(`https://${outside}`) },
    { subject: 'First', html: tracking('https://tracker.test/first') },
  ]);

  for (const subject of ['Unencrypted', 'Local', 'First']) {
    await open(page, subject);
    await expect(frameOf(page).getByText('Newsletter')).toBeVisible();
  }
  await page.waitForTimeout(1000);
  expect(loaded).toEqual([]);
  expect(connections).toBe(0);
  await expect(page.getByText('The sender can see that you opened this email and your IP address.')).toBeVisible();

  await page.getByRole('button', { name: 'Load images' }).click();
  await expect.poll(() => loaded).toEqual(expect.arrayContaining(['/first/img.png', '/first/srcset.png']));
  await expect(frameOf(page).getByAltText('one')).toHaveJSProperty('naturalWidth', 1);
  // Only images: no styles, fonts or stylesheets.
  expect(loaded.filter((path) => !path.endsWith('.png'))).toEqual([]);

  // Blocked again in the next email, and in the first one when coming back
  await open(page, 'Second');
  await expect(page.getByRole('button', { name: 'Load images' })).toBeVisible();
  await page.waitForTimeout(1000);
  expect(loaded.filter((path) => path.startsWith('/second'))).toEqual([]);
  await open(page, 'First');
  await expect(page.getByRole('button', { name: 'Load images' })).toBeVisible();

  // Unencrypted images stay blocked
  await open(page, 'Unencrypted');
  await expect(page.getByRole('button', { name: 'Load images' })).toHaveCount(0);
  expect(connections).toBe(0);

  // The counter does notice a request: this one is allowed.
  await open(page, 'Local');
  await page.getByRole('button', { name: 'Load images' }).click();
  await expect.poll(() => connections).toBeGreaterThan(0);
});

test('links are checked before they open', async ({ page, context, baseURL }) => {
  await context.route('https://target.test/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<p>Target page</p>' }),
  );
  const pixel = `data:image/png;base64,${PNG.toString('base64')}`;
  const html = `
    <p><a href="https://target.test/span"><span>nested text</span></a></p>
    <p><a href="https://target.test/image"><img src="${pixel}" width="40" height="40" alt="nested image"></a></p>
    <p><a href="https://target.test/other">paypal.com</a></p>
    <p><a href="https://p\u0430ypal.com/">international</a></p>`;
  await openInbox(page, baseURL!, [
    { subject: 'Other links', html: '<a href="https://target.test/b">second link</a>' },
    { subject: 'Plain', text: 'Verify at https://target.test/plain.' },
    { subject: 'Links', html, text: 'Plain version https://target.test/both' },
  ]);
  await open(page, 'Links');
  await expect(page.getByRole('button', { name: 'Enable links' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Load images' })).toHaveCount(0);

  await frameOf(page).getByText('nested text').click();
  await expect(dialog(page)).toContainText('https://target.test/span');
  await expect(dialog(page).getByRole('button', { name: 'Copy link' })).toBeVisible();
  await expect(dialog(page).getByRole('alert')).toHaveCount(0);
  await closeDialog(page);

  await frameOf(page).getByAltText('nested image').click();
  await expect(dialog(page)).toContainText('https://target.test/image');
  await closeDialog(page);

  // The middle button
  await frameOf(page).getByText('nested text').click({ button: 'middle' });
  await expect(dialog(page)).toBeVisible();
  await closeDialog(page);

  // Escape reaches the app while the focus is in the frame
  await frameOf(page).getByText('nested text').click();
  await expect(dialog(page)).toBeVisible();
  await frameOf(page).locator('body').press('Escape');
  await expect(dialog(page)).toHaveCount(0);

  await frameOf(page).getByText('paypal.com').click();
  await expect(dialog(page).getByRole('alert')).toContainText('The email shows paypal.com');
  await closeDialog(page);

  await frameOf(page).getByText('international').click();
  await expect(dialog(page).getByRole('alert')).toContainText('xn--');
  await closeDialog(page);

  // The dialog opens the link
  await frameOf(page).getByText('nested text').click();
  let popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open Link' }).click();
  await expect((await popup).getByText('Target page')).toBeVisible();
  await (await popup).close();

  // Enabled links open directly, in this email only
  await page.getByRole('button', { name: 'Enable links' }).click();
  popup = page.waitForEvent('popup');
  await frameOf(page).getByText('nested text').click();
  await expect((await popup).getByText('Target page')).toBeVisible();
  await (await popup).close();
  await expect(dialog(page)).toHaveCount(0);

  await open(page, 'Other links');
  await expect(page.getByRole('button', { name: 'Enable links' })).toBeVisible();
  await frameOf(page).getByText('second link').click();
  await expect(dialog(page)).toContainText('https://target.test/b');
  await closeDialog(page);

  // The plain text of an email with both, and of one with text only
  await open(page, 'Links');
  await page.getByRole('button', { name: 'Plain text' }).click();
  await page.getByRole('button', { name: 'https://target.test/both' }).click();
  await expect(dialog(page)).toContainText('https://target.test/both');
  await closeDialog(page);

  await open(page, 'Plain');
  await page.getByRole('button', { name: 'https://target.test/plain' }).click();
  await expect(dialog(page)).toContainText('https://target.test/plain');
});

test('a long email can be read to its end on small screens', async ({ page, baseURL }) => {
  await openInbox(page, baseURL!, [
    {
      subject: 'Long',
      text: 'plain',
      html: `<a href="https://target.test/">link</a><img src="https://tracker.test/x.png">${'<p>line</p>'.repeat(80)}`,
    },
  ]);
  await open(page, 'Long');
  const frame = page.locator('iframe[title="Email content"]');
  await expect(frame).toBeVisible();
  for (const [width, height] of [[1280, 720], [390, 700]]) {
    await page.setViewportSize({ width, height });
    const size = await frame.evaluate((element) => {
      const card = element.closest('[class*="col-span-2"]')!.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      return { height: box.height, below: box.bottom - card.bottom };
    });
    // The frame scrolls by itself, so none of it may be cut off.
    expect(size.height).toBeGreaterThan(150);
    expect(size.below).toBeLessThanOrEqual(0);
  }
});
