import { describe, expect, it } from 'vitest';
import { describeLink } from './link-info';

describe('describeLink', () => {
  it('shows the real domain', () => {
    expect(describeLink('https://paypal.com@evil.example/x', 'click').domain).toBe('evil.example');
    expect(describeLink('mailto:a@evil.example?subject=x', 'write').domain).toBe('evil.example');
  });

  it.each([
    ['https://evil.example', 'paypal.com'],
    ['https://evil.example', 'https://www.paypal.com/login'],
    ['https://evil.example', 'Go to paypal.com now.'],
    ['https://evil.example', 'support@paypal.com'],
    ['https://evil.example', 'pay\u200Bpal.com'],
    ['https://paypal.com.evil.example', 'paypal.com'],
    ['https://notpaypal.com', 'paypal.com'],
  ])('warns if %s is shown as "%s"', (href, text) => {
    expect(describeLink(href, text).shownDomain).toMatch(/paypal\.com/);
  });

  it.each([
    ['https://paypal.com/a', 'paypal.com'],
    ['https://www.paypal.com/a', 'https://paypal.com'],
    ['https://login.paypal.com', 'paypal.com'],
    ['https://evil.example', 'Confirm your address'],
    ['https://evil.example', 'report.pdf'],
    ['https://evil.example', 'version 2.0, e.g. this one'],
    ['mailto:a@paypal.com', 'a@paypal.com'],
  ])('does not warn if %s is shown as "%s"', (href, text) => {
    expect(describeLink(href, text).shownDomain).toBeNull();
  });

  it('gives the technical spelling of international characters', () => {
    // A Cyrillic "а".
    const info = describeLink('https://p\u0430ypal.com/x', 'click');
    expect(info.domain).toMatch(/^xn--/);
    expect(info.address).toContain('xn--');
    expect(info.international).toBe(true);
    expect(describeLink('https://paypal.com', 'click').international).toBe(false);
  });
});
