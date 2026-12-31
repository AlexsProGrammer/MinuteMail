import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import Attachments from './Attachments';

const file = (filename: string, contentType = 'application/pdf') => ({ id: filename, filename, contentType, sizeBytes: 2048 });

describe('Attachments', () => {
  it('offers a preview for images only, and all files together from two on', () => {
    const { rerender } = render(<Attachments emailId="e1" files={[file('a.pdf')]} />);
    expect(screen.getByRole('link', { name: 'Download a.pdf' })).toHaveAttribute(
      'href',
      '/api/emails/e1/attachments/a.pdf',
    );
    expect(screen.queryByRole('link', { name: 'Download all attachments' })).toBeNull();

    rerender(<Attachments emailId="e1" files={[file('a.png', 'image/png'), file('b.svg', 'image/svg+xml')]} />);
    expect(screen.getByRole('link', { name: 'Download all attachments' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Preview a.png' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Preview b.svg' })).toBeNull();
  });

  it('warns before a program is downloaded', async () => {
    render(<Attachments emailId="e1" files={[file('setup.EXE')]} />);
    expect(screen.queryByRole('link', { name: 'Download setup.EXE' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Download setup.EXE' }));
    expect(screen.getByRole('link', { name: 'Download anyway' })).toHaveAttribute(
      'href',
      '/api/emails/e1/attachments/setup.EXE',
    );
  });
});
