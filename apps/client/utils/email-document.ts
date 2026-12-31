import DOMPurify from 'dompurify';

// Emails are shown in a sandboxed frame (components/EmailFrame.tsx). This builds
// the document of that frame: cleaned HTML plus content rules of its own.

export interface EmailDocumentOptions {
  allowImages: boolean;
  linksEnabled: boolean;
}

export interface EmailDocument {
  srcDoc: string;
  /** Images that "allowImages" would load. */
  hasRemoteImages: boolean;
  hasLinks: boolean;
}

const FORBID_TAGS = [
  'script', 'iframe', 'object', 'embed', 'form', 'input', 'button',
  'meta', 'base', 'link', 'svg', 'math',
];

const LINK_PROTOCOLS = ['http:', 'https:', 'mailto:'];

// Only https can be loaded; "http:" images stay blocked in every case.
const REMOTE = /^\s*(https:|\/\/)/i;
const REMOTE_IN_SRCSET = /(^|,)\s*(https:|\/\/)/i;
const REMOTE_IN_CSS = /url\(\s*["']?\s*(https:|\/\/)/i;

/** The address of a link if it may be opened, otherwise null. */
export function safeLink(href: string): string | null {
  const trimmed = href.trim();
  const address = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
  try {
    // Without a base: relative addresses lead nowhere in an email.
    return LINK_PROTOCOLS.includes(new URL(address).protocol) ? address : null;
  } catch {
    return null;
  }
}

function hasRemoteContent(doc: Document): boolean {
  return Array.from(doc.querySelectorAll('*')).some(
    (element) =>
      REMOTE.test(element.getAttribute('src') ?? '') ||
      REMOTE.test(element.getAttribute('background') ?? '') ||
      REMOTE.test(element.getAttribute('poster') ?? '') ||
      REMOTE_IN_SRCSET.test(element.getAttribute('srcset') ?? '') ||
      REMOTE_IN_CSS.test(element.getAttribute('style') ?? '') ||
      (element.tagName === 'STYLE' && REMOTE_IN_CSS.test(element.textContent ?? '')),
  );
}

// The content rules are not enough: Firefox requests "srcset" images ahead,
// before it reads the rules of the frame. So blocked addresses are taken out.
function removeImageAddresses(doc: Document): void {
  for (const element of doc.querySelectorAll('[src], [srcset], [background], [poster]')) {
    element.removeAttribute('srcset');
    for (const name of ['src', 'background', 'poster']) {
      const value = element.getAttribute(name);
      if (value !== null && !/^\s*data:/i.test(value)) element.removeAttribute(name);
    }
  }
}

/** Returns whether there is a link that can be opened. */
function prepareLinks(doc: Document, enabled: boolean): boolean {
  let found = false;
  for (const link of doc.querySelectorAll('a[href], area[href]')) {
    const address = safeLink(link.getAttribute('href')!);
    link.removeAttribute('href');
    if (!address) continue;
    found = true;
    if (enabled) {
      link.setAttribute('href', address);
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener noreferrer');
    } else {
      link.setAttribute('data-href', address);
      link.setAttribute('tabindex', '0');
    }
  }
  return found;
}

export function buildEmailDocument(
  html: string,
  { allowImages, linksEnabled }: EmailDocumentOptions,
): EmailDocument {
  const clean = DOMPurify.sanitize(html, {
    // Keeps the <style> blocks and the attributes of <body>.
    WHOLE_DOCUMENT: true,
    FORBID_TAGS,
    FORBID_ATTR: ['ping', 'target', 'action', 'formaction'],
    // So an email cannot bring its own "data-href".
    ALLOW_DATA_ATTR: false,
  });
  const doc = new DOMParser().parseFromString(clean, 'text/html');

  const hasRemoteImages = hasRemoteContent(doc);
  if (!allowImages) removeImageAddresses(doc);
  const hasLinks = prepareLinks(doc, linksEnabled);

  const styles = Array.from(doc.querySelectorAll('head style'), (style) => style.outerHTML).join('');
  const imageSources = allowImages ? 'data: https:' : 'data:';

  const srcDoc = `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${imageSources}; style-src 'unsafe-inline'">
<meta http-equiv="x-dns-prefetch-control" content="off">
<meta name="referrer" content="no-referrer">
<style>body{margin:16px;font:14px/1.5 system-ui,sans-serif;color:#0f172a;word-break:break-word}img{max-width:100%;height:auto}a[data-href]{color:#2563eb;text-decoration:underline;cursor:pointer}</style>
${styles}</head>${doc.body.outerHTML}</html>`;

  return { srcDoc, hasRemoteImages, hasLinks };
}
