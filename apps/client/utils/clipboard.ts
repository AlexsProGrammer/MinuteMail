/** Puts text in the clipboard. Throws if the browser does not allow it. */
export async function copyText(text: string): Promise<void> {
  // The clipboard API only exists on HTTPS and localhost.
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);

  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.top = '0';
  ta.style.left = '0';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  const worked = document.execCommand('copy');
  document.body.removeChild(ta);
  if (!worked) throw new Error('The browser refused to copy');
}
