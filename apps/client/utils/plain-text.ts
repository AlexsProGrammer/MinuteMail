export interface TextPart {
  text: string;
  /** Set if the part is a web address. */
  href?: string;
}

/** Splits plain text into text and web addresses. */
export function splitAtAddresses(text: string): TextPart[] {
  // With a capturing group, every second part is a match.
  const pieces = text.split(/(https?:\/\/[^\s<>"]+)/i);
  const parts: TextPart[] = [];
  for (let i = 0; i < pieces.length; i += 2) {
    let rest = pieces[i];
    const match = pieces[i + 1];
    if (rest) parts.push({ text: rest });
    if (!match) continue;
    // Punctuation after an address belongs to the sentence.
    let address = match.replace(/[.,;:!?'\]}>]+$/, '');
    while (address.endsWith(')') && address.split('(').length < address.split(')').length) {
      address = address.slice(0, -1);
    }
    parts.push({ text: address, href: address });
    rest = match.slice(address.length);
    if (rest) pieces[i + 2] = rest + (pieces[i + 2] ?? '');
  }
  return parts;
}
