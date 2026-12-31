import { MAIL_TEXTS, renderMail } from './mail-texts';

/** The keys and the placeholders of every text, such as "invite.lines.2 {0}". */
const shape = (value: unknown, path = ''): string[] =>
  typeof value === 'string'
    ? [`${path} ${value.match(/\{\d\}/g)?.join() ?? ''}`]
    : Object.entries(value).flatMap(([key, child]) => shape(child, `${path}.${key}`));

describe('mail texts', () => {
  it('has the same emails, lines and values in every language', () => {
    expect(shape(MAIL_TEXTS.de)).toEqual(shape(MAIL_TEXTS.en));
  });

  it('escapes values and links addresses', () => {
    expect(renderMail('emailChanged', 'en', ['<b>@example.com'])).toContain('&#60;b&#62;@example.com');
    expect(renderMail('verification', 'de', ['https://a.test/#/x'])).toContain('<a href="https://a.test/#/x">');
  });
});
