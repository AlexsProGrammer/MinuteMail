import { emlFileName } from './eml';

describe('emlFileName', () => {
  const receivedAt = new Date('2026-03-04T23:00:00Z');

  it('uses date and subject without special characters', () => {
    expect(emlFileName({ receivedAt, subject: '../Re: "Grüße" 🎉\r\n' })).toBe('2026-03-04_Re_Gr_e.eml');
    expect(emlFileName({ receivedAt, subject: null })).toBe('2026-03-04_email.eml');
  });

  it('numbers duplicates', () => {
    const taken = new Set<string>();
    const names = ['Code', 'code', 'Code'].map((subject) => emlFileName({ receivedAt, subject }, taken));
    expect(names).toEqual(['2026-03-04_Code.eml', '2026-03-04_code_2.eml', '2026-03-04_Code_3.eml']);
  });
});
