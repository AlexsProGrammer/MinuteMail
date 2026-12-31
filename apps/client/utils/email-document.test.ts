import { describe, expect, it } from 'vitest';
import { buildEmailDocument } from './email-document';

const build = (html: string, options = {}) =>
  buildEmailDocument(html, { allowImages: false, linksEnabled: false, ...options });
const parse = (html: string, options = {}) =>
  new DOMParser().parseFromString(build(html, options).srcDoc, 'text/html');
const policy = (doc: Document) =>
  doc.querySelector('meta[http-equiv="Content-Security-Policy"]')!.getAttribute('content');

describe('buildEmailDocument', () => {
  it('removes code, forms and embedded content', () => {
    const doc = parse(`<p onclick="x()">Hi</p><script>x()</script><img src="x" onerror="x()">
      <iframe src="https://a.test"></iframe><object></object><embed><form action="https://a.test"><input><button>b</button></form>
      <meta http-equiv="refresh" content="0;url=https://a.test"><base href="https://a.test/">
      <link rel="preconnect" href="https://a.test"><svg onload="x()"></svg><math></math>`);
    expect(
      doc.body.querySelectorAll('script, iframe, object, embed, form, input, button, meta, base, link, svg, math'),
    ).toHaveLength(0);
    expect(doc.head.querySelectorAll('link, base, script, meta[http-equiv="refresh"]')).toHaveLength(0);
    expect(doc.documentElement.outerHTML).not.toMatch(/onclick|onerror|onload/);
    expect(doc.body.textContent).toContain('Hi');
  });

  it('keeps the formatting of a newsletter', () => {
    const doc = parse(`<html><head><style>.big { font-size: 30px }</style></head>
      <body bgcolor="#eeeeee" style="margin:0"><table width="600" align="center"><tr><td class="big" style="color:red">T</td></tr></table>
      <h1>Head</h1><ul><li>One</li></ul></body></html>`);
    expect(doc.head.textContent).toContain('.big { font-size: 30px }');
    expect(doc.body.getAttribute('bgcolor')).toBe('#eeeeee');
    expect(doc.body.getAttribute('style')).toBe('margin:0');
    expect(doc.querySelector('table')!.getAttribute('width')).toBe('600');
    expect(doc.querySelector('td')!.getAttribute('class')).toBe('big');
    expect(doc.querySelectorAll('h1, li')).toHaveLength(2);
  });

  it('allows only embedded images until they are loaded', () => {
    expect(policy(parse('<p>a</p>'))).toBe("default-src 'none'; img-src data:; style-src 'unsafe-inline'");
    expect(policy(parse('<p>a</p>', { allowImages: true }))).toBe(
      "default-src 'none'; img-src data: https:; style-src 'unsafe-inline'",
    );
  });

  it.each([
    '<img src="https://a.test/x.png">',
    '<img src="//a.test/x.png">',
    '<img srcset="x.png 1x, https://a.test/x.png 2x">',
    '<table background="https://a.test/x.png"><tr><td>a</td></tr></table>',
    '<div style="background: url(\'https://a.test/x.png\')">a</div>',
    '<style>p { background-image: url(https://a.test/x.png) }</style><p>a</p>',
    '<video poster="https://a.test/x.png"></video>',
  ])('notices the remote image in %s', (html) => {
    expect(build(html).hasRemoteImages).toBe(true);
  });

  it('does not offer to load embedded or unencrypted images', () => {
    expect(build('<img src="data:image/gif;base64,AA"><img src="http://a.test/x.png">').hasRemoteImages).toBe(false);
  });

  it('takes blocked image addresses out of the document', () => {
    const html = `<img src="https://a.test/1" srcset="https://a.test/2 1x" alt="a"><picture><source srcset="https://a.test/3">
      </picture><table background="https://a.test/4"></table><video poster="ht&#x09;tps://a.test/5"></video>
      <img src="data:image/gif;base64,AA">`;
    const blocked = build(html).srcDoc;
    expect(blocked).not.toContain('a.test');
    expect(blocked).toContain('data:image/gif;base64,AA');
    const allowed = build(html, { allowImages: true }).srcDoc;
    for (const n of [1, 2, 3, 4]) expect(allowed).toContain(`https://a.test/${n}`);
  });

  it('moves the address of disabled links aside', () => {
    const link = parse('<a href="https://a.test/x" ping="https://b.test">go</a>').querySelector('a')!;
    expect(link.hasAttribute('href')).toBe(false);
    expect(link.hasAttribute('ping')).toBe(false);
    expect(link.getAttribute('data-href')).toBe('https://a.test/x');
  });

  it('opens enabled links in a new window', () => {
    const link = parse('<a href="mailto:a@a.test" target="_self">go</a>', { linksEnabled: true }).querySelector('a')!;
    expect(link.getAttribute('href')).toBe('mailto:a@a.test');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it.each([
    'javascript:alert(1)',
    'JAVA&#x09;SCRIPT:alert(1)',
    'data:text/html,x',
    'vbscript:x',
    'ftp://a.test/',
    '/api/auth/me',
    '#top',
  ])('drops the link %s', (href) => {
    for (const linksEnabled of [false, true]) {
      const options = { linksEnabled };
      expect(build(`<a href="${href}">go</a>`, options).hasLinks).toBe(false);
      const link = parse(`<a href="${href}">go</a>`, options).querySelector('a')!;
      expect(link.hasAttribute('href') || link.hasAttribute('data-href')).toBe(false);
    }
  });

  it('does not take over a "data-href" of the email', () => {
    expect(parse('<a data-href="javascript:x()">go</a>').querySelector('a')!.hasAttribute('data-href')).toBe(false);
  });
});
