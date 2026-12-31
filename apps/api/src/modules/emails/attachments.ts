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

/** The Content-IDs that "cid:" addresses in the HTML refer to. */
function referenced(html: string): Set<string> {
  return new Set(Array.from(html.matchAll(/\bcid:([^'"\s]{1,256})/gi), (match) => match[1]));
}

/** What is stored about the files of an email. */
export function describeAttachments(files: ParsedAttachment[], html: string) {
  const refs = referenced(html);
  return files.slice(0, MAX_ATTACHMENTS).map((file, position) => {
    const type = (file.contentType ?? '').toLowerCase();
    const contentId = file.cid?.replace(/\0/g, '').slice(0, 255) || null;
    return {
      position,
      filename: cleanFileName(file.filename, position + 1),
      contentType: /^[\w.+-]+\/[\w.+-]+$/.test(type) && type.length <= 100 ? type : 'application/octet-stream',
      sizeBytes: file.content.length,
      contentId,
      isInline: !!contentId && EMBEDDABLE.test(type) && refs.has(contentId),
    };
  });
}

export interface ParsedEmail {
  parsed: ParsedMail;
  attachments: ReturnType<typeof describeAttachments>;
}

export async function parseEmail(raw: Buffer): Promise<ParsedEmail> {
  const withLinks = await simpleParser(raw, { keepCidLinks: true });
  const attachments = describeAttachments(withLinks.attachments, withLinks.html || '');
  // The second run puts embedded images into the HTML.
  return { parsed: await simpleParser(raw), attachments };
}
