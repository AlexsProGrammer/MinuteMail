import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import NoteEditor from './NoteEditor';

const edit = (value: string, key: string) => {
  const onSave = vi.fn();
  render(<NoteEditor note="Shop" onSave={onSave} />);
  fireEvent.click(screen.getByTitle('Edit note'));
  const input = screen.getByLabelText('Note');
  fireEvent.change(input, { target: { value } });
  fireEvent.keyDown(input, { key });
  return onSave;
};

describe('NoteEditor', () => {
  it('saves once with Enter', () => {
    const onSave = edit(' Bank ', 'Enter');
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith('Bank');
  });

  it('keeps the note with Escape', () => {
    expect(edit('Bank', 'Escape')).not.toHaveBeenCalled();
  });
});
