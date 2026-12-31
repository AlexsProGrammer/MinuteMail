import { test, expect } from '@playwright/test';
import { check, createInbox, logIn } from './helpers';

test('language and colour mode change without a reload and are kept', async ({ page, baseURL }) => {
  const { user } = await logIn(page, baseURL!, 'language');
  await page.goto('/#/settings');
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await page.evaluate(() => Object.assign(window, { notReloaded: true }));

  await page.getByLabel('Language').selectOption('de');
  await expect(page.getByRole('heading', { name: 'Einstellungen' })).toBeVisible();
  await expect(page.getByText('Dabei seit')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');

  await page.getByLabel('Farbschema').selectOption('dark');
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(page.locator('body')).toHaveCSS('color-scheme', 'dark');
  expect(await page.evaluate(() => 'notReloaded' in window)).toBe(true);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Einstellungen' })).toBeVisible();
  await expect(page.locator('html')).toHaveClass(/dark/);

  // The account keeps the language, also on a device that never had it.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Einstellungen' })).toBeVisible();

  // Errors of the API are shown in the language too.
  await page.getByRole('button', { name: 'Abmelden', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Willkommen zurück' })).toBeVisible();
  await page.getByLabel('E-Mail-Adresse').fill(user.email);
  await page.getByLabel('Passwort', { exact: true }).fill('wrong password');
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('E-Mail-Adresse oder Passwort ist falsch');
});

test.describe('in a German browser', () => {
  test.use({ locale: 'de-DE' });

  test('pages without a login fit every width and pass axe', async ({ page }) => {
    test.setTimeout(180_000);
    const pages: [string, string, string | RegExp][] = [
      ['home', '/#/about', /Wegwerf-E-Mail/],
      ['login', '/#/login', 'Willkommen zurück'],
      ['register', '/#/register', 'Konto anlegen'],
      ['forgot', '/#/forgot-password', 'Passwort vergessen'],
      ['reset', '/#/reset-password?token=x', 'Neues Passwort setzen'],
      ['verify', '/#/verify-email?token=x', 'Bestätigung fehlgeschlagen'],
      ['unknown', '/#/nope', 'Seite nicht gefunden'],
    ];
    for (const [name, url, heading] of pages) {
      await page.goto(url);
      await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible();
      await check(page, `de-${name}`);
    }
  });

  test('the app fits every width and passes axe, with an email on white', async ({ page, baseURL }) => {
    test.setTimeout(240_000);
    const { headers } = await logIn(page, baseURL!, 'german');
    const alias = await createInbox(page, headers, ['Short']);
    await page.goto('/#/dashboard');
    await expect(page.getByRole('heading', { name: 'Übersicht' })).toBeVisible();
    await expect(page.getByText(alias.address)).toBeVisible();
    await check(page, 'de-dashboard');

    await page.getByRole('button', { name: 'Neue Adresse' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await check(page, 'de-dialog-create');
    await page.keyboard.press('Escape');

    await page.goto(`/#/inbox/${alias.id}`);
    await expect(page.getByRole('listitem')).toHaveCount(1);
    await check(page, 'de-inbox');
    await page.setViewportSize({ width: 375, height: 700 });
    await page.getByRole('button', { name: 'Postfach-Aktionen' }).click();
    await check(page, 'de-inbox-menu');

    await page.setViewportSize({ width: 1366, height: 800 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.getByRole('button', { name: /Short/ }).first().click();
    await expect(page.frameLocator('iframe').getByText('Body of Short')).toBeVisible();
    await expect(page.locator('iframe')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await check(page, 'de-email');
    await page.getByRole('button', { name: 'Nur Text' }).click();
    await check(page, 'de-email-text');

    await page.goto('/#/settings');
    await expect(page.getByRole('heading', { name: 'Einstellungen' })).toBeVisible();
    await check(page, 'de-settings');
  });
});
