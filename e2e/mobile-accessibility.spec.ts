import { execFileSync } from 'child_process';
import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Locator, type Page } from '@playwright/test';
import nodemailer from 'nodemailer';

const WIDTHS = [320, 375, 768, 1366];
// Screenshots to look at, only if asked for.
const SHOTS = process.env.SCREENSHOT_DIR;

const mailer = () =>
  nodemailer.createTransport({ host: '127.0.0.1', port: Number(process.env.SMTP_PORT), ignoreTLS: true });
const unique = () => `${Date.now()}_${Math.floor(Math.random() * 1e6)}`;

async function register(page: Page, baseURL: string, prefix = 'mobile') {
  const user = { email: `${prefix}_${unique()}@example.com`, password: 'password123' };
  const headers = { Origin: baseURL, 'X-Forwarded-For': `203.6.${Date.now() % 250}.${Math.ceil(Math.random() * 250)}` };
  expect((await page.request.post('/api/auth/register', { data: user, headers })).ok()).toBe(true);
  return { user, headers };
}

async function logIn(page: Page, baseURL: string, prefix?: string) {
  const account = await register(page, baseURL, prefix);
  expect((await page.request.post('/api/auth/login', { data: account.user, headers: account.headers })).ok()).toBe(true);
  return account;
}

/** An address with a long name and emails with long words, which must not widen a page. */
async function createInbox(page: Page, headers: Record<string, string>, subjects: string[]) {
  const alias = await (
    await page.request.post('/api/aliases', {
      data: { slug: `w${Math.floor(Math.random() * 1e15)}`.padEnd(20, 'w').slice(0, 20), note: 'N'.repeat(60) },
      headers,
    })
  ).json();
  for (const subject of subjects) {
    await mailer().sendMail({
      from: `"${'Sender'.repeat(8)}" <${'s'.repeat(40)}@example.com>`,
      to: alias.address,
      subject,
      text: `Text of ${subject} https://example.com/${'a'.repeat(120)}`,
      html: `<p>Body of ${subject}</p><a href="https://example.com/">a link</a>`,
    });
  }
  return alias as { id: string; address: string };
}

/** Neither the page nor a container inside it scrolls sideways. */
const tooWide = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const root = document.documentElement;
    if (root.scrollWidth > window.innerWidth) found.push(`page ${root.scrollWidth}`);
    for (const element of document.querySelectorAll<HTMLElement>('body, body *')) {
      const style = getComputedStyle(element);
      if (style.visibility === 'hidden' || element.closest('.sr-only')) continue;
      const scrolls = style.overflowX === 'auto' || style.overflowX === 'scroll';
      const outside = element.getBoundingClientRect().right > window.innerWidth + 1;
      // Cut off on purpose, as with "truncate".
      let clipped = false;
      for (let parent = element.parentElement; parent && !clipped; parent = parent.parentElement) {
        clipped = getComputedStyle(parent).overflowX === 'hidden';
      }
      if ((scrolls && element.scrollWidth > element.clientWidth + 1) || (outside && !clipped)) {
        found.push(`${element.tagName} "${element.className}" ${element.scrollWidth}/${element.clientWidth}`);
      }
    }
    return found.slice(0, 5);
  });

/** No serious or critical finding of axe. */
async function expectAccessible(page: Page, where: string) {
  // A dialog that is still fading in would be measured with wrong colours.
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));
  // The content of an email is the sender's.
  const { violations } = await new AxeBuilder({ page }).exclude('iframe').analyze();
  const serious = violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).slice(0, 4).join(', ')}`);
  expect(serious, where).toEqual([]);
}

/** Every width, and axe at a phone and a desktop width. */
async function check(page: Page, name: string) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width < 700 ? 700 : 800 });
    // The page may still be adapting to the new width.
    await expect.poll(() => tooWide(page), { message: `${name} at ${width} px`, timeout: 3000 }).toEqual([]);
    if (width === 375 || width === 1366) await expectAccessible(page, `${name} at ${width} px`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}.png` });
  }
}

test('pages without a login fit every width and pass axe', async ({ page }) => {
  test.setTimeout(120_000);
  const pages: [string, string, string | RegExp][] = [
    ['home', '/#/about', /Disposable Email/],
    ['login', '/#/login', 'Welcome Back'],
    ['register', '/#/register', 'Create an Account'],
    ['forgot', '/#/forgot-password', 'Forgot Password'],
    ['reset', '/#/reset-password?token=x', 'Set a New Password'],
    ['verify', '/#/verify-email?token=x', 'Verification Failed'],
    ['privacy', '/#/privacy', 'Privacy (test)'],
    ['unknown', '/#/nope', 'Page not found'],
  ];
  for (const [name, url, heading] of pages) {
    await page.goto(url);
    await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible();
    await check(page, name);
  }
});

test('the app fits every width and passes axe, with its dialogs', async ({ page, baseURL }) => {
  test.setTimeout(240_000);
  const { headers } = await logIn(page, baseURL!, `a-very-long-account-name-${'x'.repeat(10)}`);
  await page.goto('/#/dashboard');
  await expect(page.getByText("You don't have any active aliases yet.")).toBeVisible();
  await check(page, 'dashboard-empty');

  const alias = await createInbox(page, headers, [`Subject-${'long'.repeat(30)}`, 'Short']);
  await page.reload();
  await expect(page.getByText(alias.address)).toBeVisible();
  await check(page, 'dashboard');

  const dialog = page.getByRole('dialog');
  const checkDialog = async (name: string) => {
    await expect(dialog).toBeVisible();
    await check(page, name);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  };
  await page.getByRole('button', { name: 'New Alias' }).click();
  await checkDialog('dialog-create');
  // The focus is back where the dialog was opened.
  await expect(page.getByRole('button', { name: 'New Alias' })).toBeFocused();
  await page.getByRole('button', { name: `Delete ${alias.address}` }).click();
  await checkDialog('dialog-delete-alias');

  await page.goto(`/#/inbox/${alias.id}`);
  await expect(page.getByRole('listitem')).toHaveCount(2);
  await check(page, 'inbox');
  await page.setViewportSize({ width: 375, height: 700 });
  await page.getByRole('button', { name: 'Inbox actions' }).click();
  await check(page, 'inbox-menu');

  await page.setViewportSize({ width: 1366, height: 800 });
  await page.getByRole('button', { name: /Short/ }).first().click();
  await expect(page.frameLocator('iframe').getByText('Body of Short')).toBeVisible();
  await check(page, 'email');
  await page.frameLocator('iframe').getByText('a link').click();
  await checkDialog('dialog-link');
  await page.setViewportSize({ width: 1366, height: 800 });
  await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
  await checkDialog('dialog-shortcuts');

  await page.goto('/#/settings');
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await check(page, 'settings');
  await page.getByRole('button', { name: 'Delete account' }).click();
  await checkDialog('dialog-delete-account');
});

test('the admin pages fit every width and pass axe', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  const { user } = await register(page, baseURL!, `admin-with-a-long-name-${'x'.repeat(10)}`);
  execFileSync('node', ['dist/prisma/admin-promote.js', user.email], { cwd: 'apps/api' });
  const headers = { Origin: baseURL!, 'X-Forwarded-For': '203.7.0.1' };
  expect((await page.request.post('/api/auth/login', { data: user, headers })).ok()).toBe(true);
  const invite = { email: `invited-${'y'.repeat(30)}-${unique()}@example.com`, expiresInDays: 7 };
  expect((await page.request.post('/api/invites', { data: invite, headers })).ok()).toBe(true);

  for (const [tab, ready] of [['users', 'Search by email'], ['invites', 'Create Invite'], ['overview', 'Accounts']]) {
    await page.goto(`/#/admin?tab=${tab}`);
    await expect(page.getByText(ready, { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('status', { name: /Loading/ })).toHaveCount(0);
    await check(page, `admin-${tab}`);
  }
  await page.goto('/#/admin?tab=users');
  await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await check(page, 'dialog-delete-user');
});

/** Presses Tab until the element has the focus. */
async function tabTo(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  for (let i = 0; i < 60; i++) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Not reachable with Tab: ${target}`);
}

test('the main flow with the keyboard alone', async ({ page, baseURL }) => {
  const { user } = await register(page, baseURL!, 'keyboard');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/#/login');

  await tabTo(page, page.getByLabel('Email Address'));
  await page.keyboard.type(user.email);
  await tabTo(page, page.getByLabel('Password', { exact: true }));
  await page.keyboard.type(user.password);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

  // Create an address
  await tabTo(page, page.getByRole('button', { name: 'New Alias' }));
  await page.keyboard.press('Enter');
  await expect(page.getByLabel(/^Name/)).toBeFocused();
  await page.keyboard.press('Enter');
  const title = page.getByRole('heading', { name: /@test\.local/ });
  await expect(title).toBeVisible();
  await expect(page.getByText('Live', { exact: true })).toBeVisible();
  const address = (await title.innerText()).trim();

  for (const subject of ['First', 'Second']) {
    await mailer().sendMail({ from: 'sender@example.com', to: address, subject, text: `Text of ${subject}` });
  }
  await expect(page.getByRole('listitem')).toHaveCount(2);

  // j and k move, Enter opens, u marks as unread, # deletes
  const open = (subject: string) => page.getByRole('button', { name: new RegExp(`sender@example.com.*${subject}`) });
  await page.keyboard.press('j');
  await expect(open('Second')).toBeFocused();
  await page.keyboard.press('j');
  await expect(open('First')).toBeFocused();
  await page.keyboard.press('k');
  await expect(open('Second')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Text of Second')).toBeVisible();
  await expect(page.getByText('1 unread')).toBeVisible();
  await page.keyboard.press('u');
  await expect(page.getByText('2 unread')).toBeVisible();
  await page.keyboard.press('#');
  await expect(page.getByRole('listitem')).toHaveCount(1);

  // The overview switches the keys off and on
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog')).toBeVisible();
  await tabTo(page, page.getByLabel('Keyboard shortcuts are on'));
  await page.keyboard.press('Space');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // The menu works with the arrow keys
  const extend = page.getByRole('button', { name: 'Extend', exact: true });
  await tabTo(page, extend);
  await page.keyboard.press('Enter');
  await expect(extend).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: '+10 min' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('button', { name: '+1 hour' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(extend).toBeFocused();
  await expect(extend).toHaveAttribute('aria-expanded', 'false');

  // Delete the address and log out
  await tabTo(page, page.getByRole('link', { name: 'Dashboard' }));
  await page.keyboard.press('Enter');
  await tabTo(page, page.getByRole('button', { name: `Delete ${address}` }));
  await page.keyboard.press('Enter');
  await tabTo(page, page.getByRole('button', { name: 'Delete Forever' }));
  await page.keyboard.press('Enter');
  await expect(page.getByText(address)).toHaveCount(0);
  await tabTo(page, page.getByRole('button', { name: 'Logout' }));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible();
});

test('the skip link leads to the content without leaving the page', async ({ page }) => {
  await page.goto('/#/login');
  await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await expect(page).toHaveURL(/#\/login$/);
});

test('on a phone: open an email and go back to the same place; a reload keeps it open', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 375, height: 640 });
  const { headers } = await logIn(page, baseURL!);
  const alias = await createInbox(page, headers, Array.from({ length: 20 }, (_, i) => `Mail ${i + 1}`));
  await page.goto(`/#/inbox/${alias.id}`);
  await expect(page.getByRole('listitem')).toHaveCount(20);

  const list = page.getByRole('list', { name: 'Messages' }).locator('xpath=..');
  const scrolled = () => list.evaluate((element) => element.scrollTop);
  await list.evaluate((element) => (element.scrollTop = 600));
  const before = await scrolled();
  expect(before).toBeGreaterThan(300);
  // The list scrolls, the page does not.
  expect(await page.getByRole('main').evaluate((main) => main.scrollHeight - main.clientHeight)).toBeLessThanOrEqual(0);

  const entry = page.getByRole('button', { name: /Mail 12$/ }).or(page.locator('[data-subject]', { hasText: /^Mail 12$/ }));
  await entry.first().click();
  await expect(page).toHaveURL(new RegExp(`#/inbox/${alias.id}/[0-9a-f-]{36}$`));
  await expect(page.getByRole('heading', { name: 'Mail 12', exact: true })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Messages' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Back' })).toBeFocused();
  const url = page.url();

  // The back button of the phone
  await page.goBack();
  await expect(page.getByRole('list', { name: 'Messages' })).toBeVisible();
  expect(await scrolled()).toBe(before);

  // The one of the app
  await page.locator('[data-subject]', { hasText: /^Mail 12$/ }).click();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page).toHaveURL(new RegExp(`#/inbox/${alias.id}$`));
  expect(await scrolled()).toBe(before);

  await page.goto(url);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Mail 12', exact: true })).toBeVisible();
  await expect(page).toHaveURL(url);
  // Opened directly, "Back" still leads to the list.
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page).toHaveURL(new RegExp(`#/inbox/${alias.id}$`));
});
