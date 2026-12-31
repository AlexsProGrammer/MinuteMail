import { describe, expect, it } from 'vitest';
import { parseHeaders, parsePath } from './headers';

const SOURCE = [
  'Received: from b.example',
  '\tby mx.local; Thu, 31 Dec 2026 10:00:05 +0000',
  'Received: from a.example by b.example; Thu, 31 Dec 2026 10:00:01 +0000',
  'Subject: Hello',
  '',
  'Not: a header',
].join('\r\n');

describe('parseHeaders', () => {
  it('joins folded lines and stops at the text', () => {
    expect(parseHeaders(SOURCE).map((header) => header.name)).toEqual(['Received', 'Received', 'Subject']);
  });

  it('lists the path from the first server on, with times', () => {
    expect(parsePath(parseHeaders(SOURCE))).toEqual([
      { server: 'from a.example by b.example', time: 'Thu, 31 Dec 2026 10:00:01 +0000' },
      { server: 'from b.example by mx.local', time: 'Thu, 31 Dec 2026 10:00:05 +0000' },
    ]);
  });
});
