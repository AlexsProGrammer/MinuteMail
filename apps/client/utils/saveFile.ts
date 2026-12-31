export function saveFile(content: Blob, name: string) {
  const url = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Not at once: the browser may not have started reading.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
