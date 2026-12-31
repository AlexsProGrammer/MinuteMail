import { Attachment as ParsedAttachment, ParsedMail, simpleParser } from 'mailparser';

export const MAX_ATTACHMENTS = 50;
const MAX_NAME = 150;
// Path separators are handled before; these are control, direction and invisible characters.
// eslint-disable-next-line no-control-regex
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]|\p{Surrogate}/gu;
/** Images a browser shows inside an HTML page. SVG is not one of them. */
const EMBEDDABLE = /^image\/\w+$/i;

/** A file name that is safe to show and to save. "number" counts the files of the email, from 1. */
export function cleanFileName(name: string | undefined, number: number): string {
  let clean = (name ?? '')
    .replace(HIDDEN, '')
    .split(/[/\\]/)
    .pop()!
    .trim()
    // Windows drops trailing dots, which would hide the real extension.
    .replace(/[. ]+$/, '');
  const points = Array.from(clean);
  if (points.length > MAX_NAME) {
    // The extension stays: it tells what the file is.
    const extension = /\.[^.]{1,20}$/.exec(clean)?.[0] ?? '';
    clean = points.slice(0, MAX_NAME - Array.from(extension).length).join('') + extension;
  }
  return clean && !/^\.+$/.test(clean) ? clean : `attachment-${number}`;
}

// Also inside CSS "url(…)", which the parser library misses.
const CID_ADDRESS = /\bcid:([^'"\s()<>]{1,256})/gi;
/** Every use of an image adds its whole content to the HTML. */
const MAX_INLINED = 20 * 1024 * 1024;

/** The Content-ID of a "cid:" address, which may be written with "%40" and the like. */
function contentIdOf(address: string, known: Map<string, unknown>): string {
  if (known.has(address)) return address;
  try {
    return decodeURIComponent(address);
  } catch {
    return address;
  }
}

/** Puts the images the HTML refers to into it, and says which ones are shown that way. */
export function inlineImages(html: string, files: ParsedAttachment[]) {
  const images = new Map<string, ParsedAttachment>();
  for (const file of files) {
    if (file.cid && EMBEDDABLE.test(file.contentType) && !images.has(file.cid)) images.set(file.cid, file);
  }

  const shown = new Set<ParsedAttachment>();
  let size = 0;
  const inlined = html.replace(CID_ADDRESS, (match, address: string) => {
    const file = images.get(contentIdOf(address, images));
    if (!file) return match;
    const data = `data:${file.contentType.toLowerCase()};base64,${file.content.toString('base64')}`;
    if (size + data.length > MAX_INLINED) return match;
    size += data.length;
    shown.add(file);
    return data;
  });
  return { html: inlined, shown };
}

/** What is stored about the files of an email. */
export function describeAttachments(files: ParsedAttachment[], shown: Set<ParsedAttachment>) {
  return files.slice(0, MAX_ATTACHMENTS).map((file, position) => {
    const type = (file.contentType ?? '').toLowerCase();
    const contentId = file.cid?.replace(/\0/g, '').slice(0, 255) || null;
    return {
      position,
      filename: cleanFileName(file.filename, position + 1),
      contentType: /^[\w.+-]+\/[\w.+-]+$/.test(type) && type.length <= 100 ? type : 'application/octet-stream',
      sizeBytes: file.content.length,
      contentId,
      isInline: shown.has(file),
    };
  });
}

export interface ParsedEmail {
  parsed: ParsedMail;
  attachments: ReturnType<typeof describeAttachments>;
}

export async function parseEmail(raw: Buffer): Promise<ParsedEmail> {
  const parsed = await simpleParser(raw, { keepCidLinks: true });
  const { html, shown } = inlineImages(parsed.html || '', parsed.attachments);
  if (parsed.html) parsed.html = html;
  return { parsed, attachments: describeAttachments(parsed.attachments, shown) };
}

/** The content of the attachments at these positions, read from the original. */
export async function readAttachments(raw: Buffer, positions: number[]): Promise<Buffer[]> {
  const { attachments } = await simpleParser(raw, { keepCidLinks: true });
  return positions.map((position) => attachments[position]?.content);
}

/** Entry names for a ZIP. A number tells apart files with the same name. */
export function zipNames(names: string[]): string[] {
  const taken = new Set<string>();
  return names.map((original) => {
    // yazl takes "c:" for a drive letter.
    const name = original.replace(/:/g, '_');
    const dot = name.lastIndexOf('.');
    const [base, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
    let unique = name;
    for (let number = 2; taken.has(unique.toLowerCase()); number++) unique = `${base} (${number})${extension}`;
    taken.add(unique.toLowerCase());
    return unique;
  });
}
