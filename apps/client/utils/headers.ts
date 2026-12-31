export interface Header {
  name: string;
  value: string;
}

/** The header lines of an email, folded lines joined, in their order. */
export function parseHeaders(source: string): Header[] {
  const end = source.search(/\r?\n\r?\n/);
  const headers: Header[] = [];
  for (const line of source.slice(0, end < 0 ? source.length : end).split(/\r?\n/)) {
    const last = headers[headers.length - 1];
    if (/^[ \t]/.test(line)) {
      if (last) last.value += ` ${line.trim()}`;
      continue;
    }
    const colon = line.indexOf(':');
    if (colon > 0) headers.push({ name: line.slice(0, colon), value: line.slice(colon + 1).trim() });
  }
  return headers;
}

export interface Hop {
  server: string;
  /** As the server wrote it, or empty. */
  time: string;
}

/** The servers an email passed, the first one first. Each adds its line on top. */
export function parsePath(headers: Header[]): Hop[] {
  return headers
    .filter((header) => header.name.toLowerCase() === 'received')
    .map(({ value }) => {
      const at = value.lastIndexOf(';');
      return at < 0
        ? { server: value, time: '' }
        : { server: value.slice(0, at).trim(), time: value.slice(at + 1).trim() };
    })
    .reverse();
}
