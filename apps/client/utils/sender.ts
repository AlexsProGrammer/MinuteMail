export interface Sender {
  /** Empty if the sender gave none. */
  name: string;
  address: string;
}

/** Splits a "From" value like '"Shop Support" <support@shop.test>'. */
export function parseSender(sender: string): Sender {
  const match = sender.trim().match(/^([\s\S]*)<([^<>]*)>$/);
  if (!match) {
    const value = sender.trim();
    return /^[^\s@]+@[^\s@]+$/.test(value) ? { name: '', address: value } : { name: value, address: '' };
  }
  let name = match[1].trim();
  const quoted = name.match(/^"((?:[^"\\]|\\.)*)"$/);
  if (quoted) name = quoted[1].replace(/\\(.)/g, '$1').trim();
  return { name, address: match[2].trim() };
}

/**
 * An address in the sender's name that is not the real one. A common trick to
 * look like someone else.
 */
export function addressInName({ name, address }: Sender): string | undefined {
  const found = name.match(/[^\s<>()[\]"',;:]+@[^\s<>()[\]"',;:@]+\.[^\s<>()[\]"',;:@.]+/g);
  return found?.find((other) => other.toLowerCase() !== address.toLowerCase());
}

/** What to call the sender in a sentence. */
export function senderName(sender: string): string {
  const { name, address } = parseSender(sender);
  return name || address;
}
