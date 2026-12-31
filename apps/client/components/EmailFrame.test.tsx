import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import EmailFrame, { EMAIL_SANDBOX } from './EmailFrame';

describe('EmailFrame', () => {
  it('never allows scripts', () => {
    expect(EMAIL_SANDBOX).not.toContain('allow-scripts');
    render(<EmailFrame srcDoc="<p>a</p>" onLink={() => {}} />);
    expect(screen.getByTitle('Email content').getAttribute('sandbox')).toBe(EMAIL_SANDBOX);
  });
});
