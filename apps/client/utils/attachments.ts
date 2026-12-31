// Programs, scripts and Office files with macros: opening one can take over a computer.
const RISKY = /\.(exe|com|js|vbs|bat|cmd|ps1|msi|scr|lnk|iso|apk|jar|docm|xlsm|pptm)$/i;

export const isRisky = (filename: string) => RISKY.test(filename);

/** Images that may be shown. Not SVG, which can carry code. */
const PREVIEWABLE = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

export const canPreview = (contentType: string) => PREVIEWABLE.includes(contentType);

/** A short name for the type of a file: its extension, or else its content type. */
export function typeLabel(filename: string, contentType: string): string {
  const extension = /\.([a-z0-9]{1,8})$/i.exec(filename)?.[1];
  return extension ? extension.toUpperCase() : contentType;
}
