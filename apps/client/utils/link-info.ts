export interface LinkInfo {
  /** Where the link really leads, in its technical spelling. */
  domain: string;
  /** The full address, with everything unusual encoded. */
  address: string;
  /** The domain has international characters, which can imitate others. */
  international: boolean;
  /** A different domain that the email shows as the text of the link. */
  shownDomain: string | null;
}

// Endings of file names, so that "report.pdf" is not taken for a domain.
const FILE_ENDINGS = /\.(pdf|png|jpe?g|gif|docx?|xlsx?|pptx?|txt|html?|csv|ics)$/i;

function hostOf(address: string): string | null {
  try {
    const url = new URL(address);
    const host = url.protocol === 'mailto:' ? url.pathname.split(',')[0].split('@').pop()! : url.hostname;
    // Converts international characters for mail addresses too.
    return host ? new URL(`http://${decodeURIComponent(host)}`).hostname : null;
  } catch {
    return null;
  }
}

const withoutWww = (host: string) => host.replace(/^www\./, '');

/** The first web address in the text of a link that does not belong to "domain". */
function otherDomain(text: string, domain: string): string | null {
  // Invisible characters would hide an address from this check.
  const visible = text.replace(/[\u00AD\u200B-\u200F\u2060\uFEFF]/g, '');
  for (const word of visible.split(/[\s()[\]<>"',;]+/)) {
    const candidate = word.replace(/[.:!?]+$/, '');
    const match = /^(?:https?:\/\/|[^/\s]*@)?([\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.(?:\p{L}{2,}|xn--[a-z0-9-]+))(?::\d+)?(?:[/?#]|$)/iu.exec(candidate);
    if (!match || (!candidate.includes('/') && FILE_ENDINGS.test(candidate))) continue;
    const shown = hostOf(`http://${match[1]}`);
    if (!shown) continue;
    const target = withoutWww(domain);
    const expected = withoutWww(shown);
    // A subdomain of what is shown is fine.
    if (target !== expected && !target.endsWith(`.${expected}`)) return match[1];
  }
  return null;
}

export function describeLink(href: string, text: string): LinkInfo {
  const domain = hostOf(href) ?? '';
  let address = href;
  try {
    address = new URL(href).href;
  } catch {
    // Shown as written.
  }
  return {
    domain,
    address,
    international: domain.split('.').some((label) => label.startsWith('xn--')),
    shownDomain: otherDomain(text, domain),
  };
}
