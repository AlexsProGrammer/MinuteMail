import { describe, it, expect } from '@jest/globals';
import { detectCode } from './detect-code';

// Modelled on the verification emails of common services, with made-up names and numbers.
type Sample = [code: string | null, subject: string, text: string];

const WITH_CODE: Sample[] = [
  ['482913', 'Your verification code', 'Hi,\n\nYour verification code is 482913. It expires in 10 minutes.\n\n© 2026 Example Inc.'],
  ['G-482913', 'Sign-in attempt', 'G-482913 is your Example verification code.'],
  ['193847', '193847 is your login code', 'Use it to finish signing in.'],
  ['554210', 'Confirm your email', 'Enter this code to verify your email address:\n\n554210\n\nIf you did not ask for this, ignore this email.'],
  ['739201', '[CodeHost] Please verify your device', 'Hey alex!\n\nA sign in attempt requires further verification.\n\nDevice: Firefox on Linux\nVerification code: 739201\n\nThanks,\nThe Team'],
  ['8812', 'Your one-time PIN', 'Your one-time PIN is 8812. Never share it with anyone.'],
  ['204815', 'Security code', 'Security code: 204815\n\nQuestions? Call +1 800 555 0199.'],
  ['661904', 'Verify your account', 'Your code is 661 904. It is valid for 15 minutes.'],
  ['661905', 'Verify your account', 'Your code is 661-905.'],
  ['AB12-CD34', 'Your sign-in code', 'Paste this code into the window you started from:\nAB12-CD34'],
  ['K7QX9P', 'Verification', 'Your verification code is K7QX9P.'],
  ['90210455', 'One-time passcode', 'Use the passcode 90210455 to continue.'],
  ['3159', 'Reset your password', 'We received a request.\n\nYour OTP: 3159\n\nOrder number 778812 is not affected.'],
  ['118822', 'Your Shop code', 'Hello,\n\n118822 is your code for Shop.\n\nShop GmbH, Hauptstraße 5, 10115 Berlin'],
  ['402817', 'Dein Bestätigungscode', 'Hallo,\n\ndein Bestätigungscode lautet: 402817\n\nEr ist 10 Minuten gültig.'],
  ['774301', 'Sicherheitscode für Ihr Konto', 'Bitte verwenden Sie den folgenden Sicherheitscode:\n\n774301\n\nMit freundlichen Grüßen'],
  ['5093', 'Ihr Einmalcode', 'Ihr Einmalcode: 5093. Geben Sie ihn niemals weiter.'],
  ['662190', 'Anmeldung bestätigen', 'Ihr Anmeldecode ist 662190.\n\nKundennummer: 12345678\nTelefon: 030 1234567'],
  ['845120', '845120 ist dein Verifizierungscode', 'Gib ihn in der App ein.'],
  ['330912', 'Neuer Login', 'Um dich anzumelden, gib diesen Code ein: 330912\n\nStand: 31. Dezember 2026'],
  ['1947', 'Deine PIN', 'Deine neue PIN lautet 1947.'],
  ['290473', 'E-Mail-Adresse bestätigen', 'Code zur Bestätigung:\n290473\n\nBeispiel AG · Ringstraße 2 · 50667 Köln'],
  ['583920', 'Welcome', 'Thanks for signing up! To verify your address, type the following number:\n\n    583920\n'],
  ['467001', 'Your code', 'Code: 467001\nRequested on 12/31/2026 at 11:52 from 192.168.4.20.'],
  ['715530', 'Verify it’s you', 'Your security code is 715530.\nTicket #55821734\nhttps://example.com/verify?id=99887766'],
  ['238846', 'Your login code for Acme', 'Here is your login code for Acme: 238846'],
  ['909132', 'Authentication', 'Use verification code 909132 for Example authentication.'],
  ['4471', 'Delivery PIN', 'Give the driver this PIN: 4471. Tracking number: 003404340000.'],
  ['652281', 'Bestätigen Sie Ihre Zahlung', 'Ihr Code: 652281\nBetrag: 1299 EUR\nRechnungsnummer 20261234'],
  ['771204', 'Passwort zurücksetzen', 'Der Code zum Zurücksetzen deines Passworts ist 771204.'],
  ['120394', 'Login verification', '<#> 120394 is your verification code. Do not share it.'],
  ['QW8-4RT2', 'Device verification', 'Enter the code QW8-4RT2 on your device.'],
];

const WITHOUT_CODE: Sample[] = [
  [null, 'Your order 4829133 has shipped', 'Order number: 4829133\nTotal: €49.99\nTrack your parcel with tracking number 00340434161094.'],
  [null, 'Ihre Rechnung', 'Rechnungsnummer: 202612345\nBetrag 1499 EUR, fällig am 15.01.2027.\nKundennummer 884213'],
  [null, 'Newsletter December 2026', 'Read our code of conduct.\n© 2026 Example Inc., 500 Howard Street, San Francisco, CA 94105'],
  [null, 'Your discount inside', 'Use promo code 20261231 or discount code SAVE2026 at checkout.'],
  [null, 'Please verify your email', 'Click the link to verify:\nhttps://example.com/verify/482913?token=AB12CD34'],
  [null, 'Two codes', 'Your old code 111222 no longer works.\nThe backup code 333444 works.'],
  [null, 'Meeting notes', 'We shipped 12000 units in 2026. The budget is 45000 USD.'],
  [null, 'Verification required', 'Please call us to verify your account: +49 30 901820 or 030 1234 5678.'],
  [null, 'Konto bestätigt', 'Dein Konto wurde seit 2024 nicht verifiziert. Bitte melde dich an.\nMusterweg 3, 10115 Berlin'],
  [null, 'Code review requested', 'Pull request 12345 was opened on March 2026. Please review the changes.'.padEnd(200) + 'Reference: 99887766'],
  [null, 'Your statement', 'Account number 12345678. Transaction ID: 4FJ8K2LQ9.'],
];

describe('detectCode', () => {
  const samples = [...WITH_CODE, ...WITHOUT_CODE];

  it('is tested with at least 40 emails, a quarter of them without a code', () => {
    expect(samples.length).toBeGreaterThanOrEqual(40);
    expect(WITHOUT_CODE.length / samples.length).toBeGreaterThanOrEqual(0.25);
  });

  it('reports no wrong code', () => {
    const wrong = samples
      .map(([code, subject, text]) => ({ subject, code, found: detectCode({ subject, text }) }))
      .filter(({ code, found }) => found !== null && found !== code);
    expect(wrong).toEqual([]);
  });

  it('finds at least 85 % of the codes', () => {
    const missed = WITH_CODE.filter(([code, subject, text]) => detectCode({ subject, text }) !== code);
    expect(1 - missed.length / WITH_CODE.length).toBeGreaterThanOrEqual(0.85);
    expect(missed.map(([, subject]) => subject)).toEqual([]);
  });

  it('returns nothing without a signal word or with two equal candidates', () => {
    expect(detectCode({ subject: 'Hello', text: 'The number is 482913.' })).toBeNull();
    expect(detectCode({ subject: 'Codes', text: 'Code: 111222\nCode: 333444' })).toBeNull();
    expect(detectCode({})).toBeNull();
  });
});
