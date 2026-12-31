import { describe, it, expect } from '@jest/globals';
import { cleanFileName, zipNames } from './attachments';

describe('cleanFileName', () => {
  it.each([
    ['../../etc/passwd', 'passwd'],
    ['C:\\Users\\a\\report.pdf', 'report.pdf'],
    ['evil\u202Efdp.exe', 'evilfdp.exe'],
    ['line\r\nbreak\0.txt', 'linebreak.txt'],
    ['program.exe . .', 'program.exe'],
    ['..', 'attachment-3'],
    ['', 'attachment-3'],
    [undefined, 'attachment-3'],
  ])('cleans %j', (name, expected) => {
    expect(cleanFileName(name, 3)).toBe(expected);
  });

  it('keeps the extension of a name that is too long', () => {
    const name = cleanFileName(`${'ä'.repeat(300)}.exe`, 1);
    expect(Array.from(name)).toHaveLength(150);
    expect(name.endsWith('.exe')).toBe(true);
  });
});

describe('zipNames', () => {
  it('numbers names that are taken and replaces colons', () => {
    expect(zipNames(['a.txt', 'A.txt', 'c:b', 'a.txt'])).toEqual(['a.txt', 'A (2).txt', 'c_b', 'a (3).txt']);
  });
});
