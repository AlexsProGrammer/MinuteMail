import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import nodemailer from 'nodemailer';

const WIDTHS = [320, 375, 768, 1366];
// Screenshots to look at, only if asked for.
const SHOTS = process.env.SCREENSHOT_DIR;

export const mailer = () =>
  nodemailer.createTransport({ host: '127.0.0.1', port: Number(process.env.SMTP_PORT), ignoreTLS: true });
export const unique = () => `${Date.now()}_${Math.floor(Math.random() * 1e6)}`;

export async function register(page: Page, baseURL: string, prefix = 'mobile') {
  const user = { email: `${prefix}_${unique()}@example.com`, password: 'password123' };
  const headers = { Origin: baseURL, 'X-Forwarded-For': `203.6.${Date.now() % 250}.${Math.ceil(Math.random() * 250)}` };
  expect((await page.request.post('/api/auth/register', { data: user, headers })).ok()).toBe(true);
  return { user, headers };
}

export async function logIn(page: Page, baseURL: string, prefix?: string) {
  const account = await register(page, baseURL, prefix);
  expect((await page.request.post('/api/auth/login', { data: account.user, headers: account.headers })).ok()).toBe(true);
  return account;
}

/** An address with a long name and emails with long words, which must not widen a page. */
export async function createInbox(page: Page, headers: Record<string, string>, subjects: string[]) {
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
export const tooWide = (page: Page) =>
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

/** Every width, and axe at a phone and a desktop width in both colour modes. */
export async function check(page: Page, name: string) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width < 700 ? 700 : 800 });
    // The page may still be adapting to the new width.
    await expect.poll(() => tooWide(page), { message: `${name} at ${width} px`, timeout: 3000 }).toEqual([]);
    if (width === 375 || width === 1366) {
      // Contrast and the rest, in both colour modes. The system's choice applies.
      for (const colorScheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme });
        await expect(page.locator('html')).toHaveClass(colorScheme === 'dark' ? /dark/ : /^(?!.*dark)/);
        await expectAccessible(page, `${name} at ${width} px, ${colorScheme}`);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}-${colorScheme}.png` });
      }
      await page.emulateMedia({ colorScheme: 'light' });
    } else if (SHOTS) {
      await page.screenshot({ path: `${SHOTS}/${name}-${width}.png` });
    }
  }
}
